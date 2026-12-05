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
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class AdminActivityLogService implements AdminActivityLogUseCase {

    private final AdminActionLogPort log;
    private final GetPublicProfilesUseCase profiles;

    public AdminActivityLogService(AdminActionLogPort log, GetPublicProfilesUseCase profiles) {
        this.log = log;
        this.profiles = profiles;
    }

    @Override
    public LogPage list(UUID adminId, String actionType, Instant from, Instant to, int page, int limit) {
        AdminInputs.requirePaging(page, limit);
        if (from != null && to != null && !from.isBefore(to)) {
            throw AdminInputs.invalid("to", "to must be after from");
        }
        Filter filter = new Filter(adminId, actionType == null || actionType.isBlank() ? null : actionType, from, to);
        List<Entry> entries = log.page(filter, Paging.offset(page, limit), limit);
        Map<UUID, PublicProfile> names = profiles.publicProfiles(
                new HashSet<>(entries.stream().map(Entry::adminId).toList()));
        List<LogEntry> items = entries.stream().map(e -> new LogEntry(e.logId(), e.adminId(),
                names.containsKey(e.adminId()) ? names.get(e.adminId()).fullName() : null, e.actionType(),
                e.targetEntity(), e.targetId(), e.detail(), e.actedAt())).toList();
        return new LogPage(items, page, limit, log.count(filter));
    }
}
