package com.pela.social.application.usecase;

import com.pela.identity.application.port.in.UserAdministrationUseCase;
import com.pela.shared.application.port.out.AdminAuditPort;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.application.usecase.AdminInputs;
import com.pela.shared.domain.Paging;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.social.application.port.in.UserReportAdminUseCase;
import com.pela.social.application.port.out.UserReportPort;
import com.pela.social.application.port.out.UserReportPort.AdminRow;
import com.pela.social.application.port.out.UserReportPort.ReportFilter;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class UserReportAdminService implements UserReportAdminUseCase {

    static final String MAX_DAYS = "admin.suspend_max_days";
    static final String RETENTION_DAYS = "report.closed_retention_days";
    static final String BULK_MAX = "admin.bulk_max_reports";

    private final UserReportPort reports;
    private final UserAdministrationUseCase users;
    private final AdminAuditPort audit;
    private final TransactionPort tx;
    private final SettingsPort settings;
    private final ClockPort clock;

    public UserReportAdminService(UserReportPort reports, UserAdministrationUseCase users, AdminAuditPort audit,
            TransactionPort tx, SettingsPort settings, ClockPort clock) {
        this.reports = reports;
        this.users = users;
        this.audit = audit;
        this.tx = tx;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public ReportPage list(ListQuery q) {
        boolean closed = closed(q.status());
        AdminInputs.requirePaging(q.page(), q.limit());
        if (q.reason() != null && !REASONS.contains(q.reason())) {
            throw AdminInputs.invalid("reason", "Unknown reason");
        }
        var range = AdminInputs.dateRange(q.from(), q.to(), AdminInputs.zone(settings));
        var sort = AdminInputs.sort(q.sort(), Set.of("createdAt"), new AdminInputs.Sort("createdAt", false));
        boolean counts = q.includeCounts();
        ReportFilter filter = new ReportFilter(closed, q.reason(), range.fromInclusive(), range.toExclusive(),
                sort.ascending());
        List<AdminRow> rows = reports.page(filter, Paging.offset(q.page(), q.limit()), q.limit());
        return new ReportPage(views(rows), q.page(), q.limit(), reports.count(filter),
                counts ? reports.countByStatus() : null);
    }

    @Override
    public ReportView detail(UUID reportId) {
        return views(List.of(row(reportId))).get(0);
    }

    @Override
    public BanResult ban(UUID adminId, UUID reportId, Integer days, String reason) {
        int max = settings.requiredInt(MAX_DAYS);
        if (days != null && (days < 1 || days > max)) {
            throw AdminInputs.invalid("days", "days must be in 1.." + max + " or null for a permanent ban");
        }
        AdminRow report = row(reportId);
        requireOpen(report);
        Instant now = clock.now();
        if (users.find(report.targetId()).isEmpty()) {
            // UC-29 E1: người bị báo cáo đã xoá hẳn - tự đóng báo cáo
            tx.inTransaction(() -> {
                reports.dismiss(reportId, adminId, now);
                audit.record(adminId, "report.auto_close", "user_report", reportId.toString(),
                        Map.of("reason", "reported_user_deleted"));
                return null;
            });
            throw new ConflictException("REPORTED_USER_DELETED", "Reported account no longer exists; report closed",
                    null);
        }
        Instant until = days == null ? null : now.plus(Duration.ofDays(days));
        return tx.inTransaction(() -> {
            var change = users.suspendFromReport(report.targetId(), until, reason);
            List<UUID> closed = reports.actionAllOpenAbout(report.targetId(),
                    days == null ? "ban_permanent" : "ban_temporary", days, adminId, now);
            Map<String, Object> after = new LinkedHashMap<>();
            after.put("status", change.after());
            after.put("suspendedUntil", change.suspendedUntil());
            after.put("reason", change.reason());
            after.put("closedReportIds", closed);
            Map<String, Object> detail = new LinkedHashMap<>();
            detail.put("before", Map.of("status", change.before()));
            detail.put("after", after);
            audit.record(adminId, "report.ban", "user_report", reportId.toString(), detail);
            return new BanResult(new BannedReport(reportId, "actioned", now),
                    new BannedUser(report.targetId(), "suspended", change.suspendedUntil()), closed,
                    change.authSync());
        });
    }

    @Override
    public ReportView ignore(UUID adminId, UUID reportId) {
        AdminRow report = row(reportId);
        requireOpen(report);
        if (!dismiss(adminId, reportId)) {
            throw notOpen();
        }
        return detail(reportId);
    }

    @Override
    public BatchResult ignoreAll(UUID adminId, List<UUID> reportIds) {
        if (reportIds == null || reportIds.isEmpty() || reportIds.contains(null)) {
            throw AdminInputs.invalid("reportIds", "reportIds is required");
        }
        Set<UUID> unique = new LinkedHashSet<>(reportIds);
        int max = settings.requiredInt(BULK_MAX);
        if (unique.size() > max) {
            throw AdminInputs.invalid("reportIds", "At most " + max + " reports per request");
        }
        List<UUID> succeeded = new ArrayList<>();
        List<Skipped> skipped = new ArrayList<>();
        for (UUID id : unique) {
            if (reports.findRow(id).isEmpty()) {
                skipped.add(new Skipped(id, "not_found"));
            } else if (dismiss(adminId, id)) {
                succeeded.add(id);
            } else {
                skipped.add(new Skipped(id, "already_closed"));
            }
        }
        return new BatchResult(succeeded, skipped);
    }

    /** false = báo cáo đã đóng (kể cả khi Admin khác vừa xử lý xong). */
    private boolean dismiss(UUID adminId, UUID reportId) {
        return tx.inTransaction(() -> {
            if (!reports.dismiss(reportId, adminId, clock.now())) {
                return false;
            }
            audit.record(adminId, "report.ignore", "user_report", reportId.toString(),
                    Map.of("before", Map.of("status", "open"), "after", Map.of("status", "dismissed")));
            return true;
        });
    }

    @Override
    public ReportSummary aboutUser(UUID userId, int limit) {
        return new ReportSummary(reports.countAbout(userId), reports.openCountAbout(userId),
                views(reports.aboutTarget(userId, limit)));
    }

    @Override
    public ReportSummary byUser(UUID userId, int limit) {
        List<AdminRow> rows = reports.byReporter(userId, limit);
        int open = (int) rows.stream().filter(r -> "open".equals(r.status())).count();
        return new ReportSummary(reports.countByReporter(userId), open, views(rows));
    }

    private List<ReportView> views(List<AdminRow> rows) {
        Set<UUID> ids = new HashSet<>();
        rows.forEach(r -> {
            if (r.reporterId() != null) {
                ids.add(r.reporterId());
            }
            ids.add(r.targetId());
        });
        Map<UUID, Party> parties = new HashMap<>();
        for (UUID id : ids) {
            users.find(id).ifPresent(u -> parties.put(id, new Party(u.userId(), u.fullName(), u.username(),
                    u.avatarUrl(), u.status(), "suspended".equals(u.status()) ? u.suspendedUntil() : null)));
        }
        Map<UUID, Integer> openCounts = new HashMap<>();
        return rows.stream().map(r -> new ReportView(r.reportId(),
                r.reporterId() == null ? null : parties.get(r.reporterId()), parties.get(r.targetId()), r.reason(),
                r.note(), r.status(), r.action(), r.banDays(),
                openCounts.computeIfAbsent(r.targetId(), reports::openCountAbout), r.resolvedBy(), r.resolvedAt(),
                r.createdAt())).toList();
    }

    private AdminRow row(UUID reportId) {
        return reports.findRow(reportId)
                .orElseThrow(() -> new NotFoundException("REPORT_NOT_FOUND", "Report not found", null));
    }

    private static void requireOpen(AdminRow r) {
        if (!"open".equals(r.status())) {
            throw notOpen();
        }
    }

    private static ConflictException notOpen() {
        return new ConflictException("REPORT_ALREADY_CLOSED", "Report is already closed", null);
    }

    @Override
    public int purgeClosed() {
        return reports.deleteClosedBefore(clock.now().minus(Duration.ofDays(settings.requiredInt(RETENTION_DAYS))));
    }

    @Override
    public Map<UUID, UUID> reportedUsers(java.util.Collection<UUID> reportIds) {
        return reportIds.isEmpty() ? Map.of() : reports.targets(reportIds);
    }

    private static boolean closed(String status) {
        if (status == null || status.equals("open")) {
            return false;
        }
        if (status.equals("closed")) {
            return true;
        }
        throw AdminInputs.invalid("status", "status must be open or closed");
    }
}
