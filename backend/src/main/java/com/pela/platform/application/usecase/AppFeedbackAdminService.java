package com.pela.platform.application.usecase;

import com.pela.identity.application.port.in.UserAdministrationUseCase;
import com.pela.listening.application.port.in.ListeningClipAdminUseCase;
import com.pela.platform.application.port.in.AppFeedbackAdminUseCase;
import com.pela.platform.application.port.out.AppFeedbackPort;
import com.pela.platform.application.port.out.AppFeedbackPort.RatingSummary;
import com.pela.platform.application.port.out.AppFeedbackPort.ReportFilter;
import com.pela.platform.application.port.out.AppFeedbackPort.ReportRow;
import com.pela.shared.application.port.out.AdminAuditPort;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.StoragePort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.application.usecase.AdminInputs;
import com.pela.shared.domain.Paging;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.PelaException;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class AppFeedbackAdminService implements AppFeedbackAdminUseCase {

    private static final Logger log = LoggerFactory.getLogger(AppFeedbackAdminService.class);
    static final int NOTE_MAX = 500;
    static final int TITLE_MAX = 80;
    static final int TREND_PERIODS = 12;
    static final int PURGE_BATCH = 50;
    /** SEC-7: URL ký ảnh chụp báo lỗi hết hạn sau 5 phút. */
    static final Duration SCREENSHOT_TTL = Duration.ofMinutes(5);

    private final AppFeedbackPort port;
    private final UserAdministrationUseCase users;
    private final WritingPromptAdminUseCase prompts;
    private final ListeningClipAdminUseCase clips;
    private final StoragePort storage;
    private final AdminAuditPort audit;
    private final TransactionPort tx;
    private final SettingsPort settings;
    private final ClockPort clock;

    public AppFeedbackAdminService(AppFeedbackPort port, UserAdministrationUseCase users,
            WritingPromptAdminUseCase prompts, ListeningClipAdminUseCase clips, StoragePort storage,
            AdminAuditPort audit, TransactionPort tx, SettingsPort settings, ClockPort clock) {
        this.port = port;
        this.users = users;
        this.prompts = prompts;
        this.clips = clips;
        this.storage = storage;
        this.audit = audit;
        this.tx = tx;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public Page<AdminReport> reports(ReportQuery q) {
        boolean closed;
        if (q.status() == null || q.status().equals("open")) {
            closed = false;
        } else if (q.status().equals("closed")) {
            closed = true;
        } else {
            throw AdminInputs.invalid("status", "status must be open or closed");
        }
        if (q.category() != null && !CATEGORIES.contains(q.category())) {
            throw AdminInputs.invalid("category", "category must be one of " + CATEGORIES);
        }
        if (q.source() != null && !SOURCES.contains(q.source())) {
            throw AdminInputs.invalid("source", "source must be one of " + SOURCES);
        }
        AdminInputs.requirePaging(q.page(), q.limit());
        var range = AdminInputs.dateRange(q.from(), q.to(), AdminInputs.zone(settings));
        ReportFilter filter = new ReportFilter(closed, q.category(), q.source(), range.fromInclusive(),
                range.toExclusive());
        List<AdminReport> items = port.pageReports(filter, Paging.offset(q.page(), q.limit()), q.limit()).stream()
                .map(this::view).toList();
        return new Page<>(items, q.page(), q.limit(), port.countReports(filter),
                q.includeCounts() ? port.countReportsByStatus() : null);
    }

    @Override
    public AdminReport report(UUID reportId) {
        return view(row(reportId));
    }

    @Override
    public AdminReport resolve(UUID adminId, UUID reportId, String note) {
        return close(adminId, reportId, "resolved", note);
    }

    @Override
    public AdminReport dismiss(UUID adminId, UUID reportId, String note) {
        return close(adminId, reportId, "dismissed", note);
    }

    private ReportRow row(UUID reportId) {
        return port.findReportRow(reportId)
                .orElseThrow(() -> new NotFoundException("APP_REPORT_NOT_FOUND", "App report not found", null));
    }

    private AdminReport close(UUID adminId, UUID reportId, String status, String rawNote) {
        String note = rawNote == null || rawNote.isBlank() ? null : rawNote.trim();
        if (note != null && note.length() > NOTE_MAX) {
            throw AdminInputs.invalid("note", "note must be at most " + NOTE_MAX + " characters");
        }
        ReportRow before = row(reportId);
        tx.inTransaction(() -> {
            if (!port.closeReport(reportId, status, note, adminId, clock.now())) {
                throw new ConflictException("REPORT_ALREADY_CLOSED", "Report is already closed", null);
            }
            Map<String, Object> after = new LinkedHashMap<>();
            after.put("status", status);
            after.put("note", note);
            audit.record(adminId, "app_report." + (status.equals("resolved") ? "resolve" : "dismiss"), "app_report",
                    reportId.toString(), Map.of("before", Map.of("status", "open"), "after", after));
            return null;
        });
        if (before.screenshotPath() != null) {
            deleteScreenshot(reportId, before.screenshotPath());
        }
        return report(reportId);
    }

    /** DI-7: Storage lỗi thì giữ đường dẫn để job dọn thử lại (K29). */
    private boolean deleteScreenshot(UUID reportId, String path) {
        try {
            storage.delete(StoragePort.IMPORTS_BUCKET, path);
            port.clearScreenshot(reportId);
            return true;
        } catch (RuntimeException ex) {
            log.warn("Screenshot delete failed, will retry: reportId={}, error={}", reportId,
                    ex.getClass().getSimpleName());
            return false;
        }
    }

    @Override
    public int purgeClosedScreenshots() {
        int done = 0;
        for (ReportRow r : port.closedWithScreenshot(PURGE_BATCH)) {
            if (deleteScreenshot(r.reportId(), r.screenshotPath())) {
                done++;
            }
        }
        return done;
    }

    private AdminReport view(ReportRow r) {
        Party reporter = r.userId() == null ? null : users.find(r.userId())
                .map(u -> new Party(u.userId(), u.fullName(), u.username(), u.avatarUrl(), u.status())).orElse(null);
        Screenshot screenshot = null;
        if ("open".equals(r.status()) && r.screenshotPath() != null) {
            try {
                screenshot = new Screenshot(storage.signedUrl(StoragePort.IMPORTS_BUCKET, r.screenshotPath(),
                        SCREENSHOT_TTL), clock.now().plus(SCREENSHOT_TTL));
            } catch (RuntimeException ex) {
                log.warn("Screenshot signing failed: reportId={}", r.reportId());
            }
        }
        return new AdminReport(r.reportId(), r.userId(), r.category(), r.message(), r.source(), r.context(),
                r.questionId(), r.clipId(), reporter, related(r), screenshot, r.status(), r.resolutionNote(),
                r.resolvedBy(), r.resolvedAt(), r.createdAt());
    }

    /** UC-29 A1: mục kho đề liên quan; ưu tiên clip (câu Listening thuộc clip), sau đó đề Writing. */
    private Related related(ReportRow r) {
        if (r.clipId() != null) {
            try {
                var clip = clips.detail(r.clipId());
                return new Related("clip", clip.clipId(), clip.title(), clip.status());
            } catch (PelaException ex) {
                // clip đã bị xoá hẳn: bỏ qua
            }
        }
        if (r.questionId() != null) {
            return prompts.find(r.questionId()).map(p -> new Related("question", p.questionId(), title(p.text()),
                    p.status())).orElse(null);
        }
        return null;
    }

    private static String title(String text) {
        if (text == null) {
            return null;
        }
        String t = text.strip().replaceAll("\\s+", " ");
        return t.length() <= TITLE_MAX ? t : t.substring(0, TITLE_MAX - 1) + "…";
    }

    @Override
    public RatingsView ratings(String range, int page, int limit) {
        String r = range == null ? "month" : range;
        if (!r.equals("month") && !r.equals("year")) {
            throw AdminInputs.invalid("range", "range must be month or year");
        }
        AdminInputs.requirePaging(page, limit);
        return new RatingsView(port.ratingSummary(), trend(r), port.pageRatings(Paging.offset(page, limit), limit),
                page, limit, port.countRatings());
    }

    /** K26: 12 tuần (thứ Hai) hoặc 12 tháng gần nhất, đủ mọi kỳ (kỳ trống: count 0, average null). */
    List<TrendPoint> trend(String range) {
        ZoneId zone = AdminInputs.zone(settings);
        LocalDate today = LocalDate.ofInstant(clock.now(), zone);
        boolean monthly = range.equals("year");
        LocalDate last = monthly ? today.withDayOfMonth(1) : today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        LocalDate first = monthly ? last.minusMonths(TREND_PERIODS - 1L) : last.minusWeeks(TREND_PERIODS - 1L);
        Instant from = first.atStartOfDay(zone).toInstant();
        Instant to = today.plusDays(1).atStartOfDay(zone).toInstant();
        var found = port.ratingTrend(from, to, zone, monthly ? "month" : "week");
        List<TrendPoint> out = new ArrayList<>();
        for (LocalDate p = first; !p.isAfter(last); p = monthly ? p.plusMonths(1) : p.plusWeeks(1)) {
            var point = found.get(p);
            out.add(point == null ? new TrendPoint(p, null, 0) : new TrendPoint(p, point.average(), point.count()));
        }
        return out;
    }

    @Override
    public RatingSummary ratingSummary() {
        return port.ratingSummary();
    }
}
