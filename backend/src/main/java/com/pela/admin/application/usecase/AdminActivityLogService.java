package com.pela.admin.application.usecase;

import com.pela.admin.application.port.in.AdminActivityLogUseCase;
import com.pela.admin.application.port.out.AdminActionLogPort;
import com.pela.admin.application.port.out.AdminActionLogPort.Entry;
import com.pela.admin.application.port.out.AdminActionLogPort.Filter;
import com.pela.identity.application.port.in.GetPublicProfilesUseCase;
import com.pela.identity.application.port.in.GetPublicProfilesUseCase.PublicProfile;
import com.pela.shared.application.usecase.AdminInputs;
import com.pela.shared.domain.Paging;
import java.time.Instant;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class AdminActivityLogService implements AdminActivityLogUseCase {

    private final AdminActionLogPort log;
    private final GetPublicProfilesUseCase profiles;
    private final AuditTargetLabels labels;

    private final com.pela.shared.application.port.out.SettingsPort settings;

    public AdminActivityLogService(AdminActionLogPort log, GetPublicProfilesUseCase profiles, AuditTargetLabels labels,
            com.pela.shared.application.port.out.SettingsPort settings) {
        this.log = log;
        this.profiles = profiles;
        this.labels = labels;
        this.settings = settings;
    }

    @Override
    public LogPage search(UUID adminId, String actionType, java.time.LocalDate from, java.time.LocalDate to,
            int page, int limit) {
        var range = AdminInputs.dateRange(from, to, AdminInputs.zone(settings));
        return list(adminId, actionType, range.fromInclusive(), range.toExclusive(), page, limit);
    }

    @Override
    public LogPage list(UUID adminId, String actionType, Instant from, Instant to, int page, int limit) {
        AdminInputs.requirePaging(page, limit);
        if (from != null && to != null && !from.isBefore(to)) {
            throw AdminInputs.invalid("to", "to must be after from");
        }
        Filter filter = new Filter(adminId, actionTypes(actionType), from, to);
        List<Entry> entries = log.page(filter, Paging.offset(page, limit), limit);
        Map<UUID, PublicProfile> names = profiles.publicProfiles(
                new HashSet<>(entries.stream().map(Entry::adminId).toList()));
        Map<UUID, String> targets = labels.labels(entries);
        List<LogEntry> items = entries.stream().map(e -> new LogEntry(e.logId(), e.adminId(),
                names.containsKey(e.adminId()) ? names.get(e.adminId()).fullName() : null, e.actionType(),
                e.targetEntity(), e.targetId(), targets.get(e.logId()), AuditDetailView.of(e.detail()),
                e.actedAt())).toList();
        return new LogPage(items, page, limit, log.count(filter));
    }

    private static List<String> actionTypes(String raw) {
        return raw == null ? List.of()
                : Arrays.stream(raw.split(",")).map(String::strip).filter(s -> !s.isEmpty()).distinct().toList();
    }
}
