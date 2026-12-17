package com.pela.sync.application.usecase;

import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.sync.application.port.in.PurgeSyncConflictsUseCase;
import com.pela.sync.application.port.in.RecordSyncConflictUseCase;
import com.pela.sync.application.port.out.SyncConflictPort;
import com.pela.sync.application.port.out.SyncConflictPort.NewConflict;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class SyncConflictService implements RecordSyncConflictUseCase, PurgeSyncConflictsUseCase {

    static final String RETENTION_DAYS = "sync.conflict_retention_days";

    private final SyncConflictPort conflicts;
    private final SettingsPort settings;
    private final ClockPort clock;
    private final IdGeneratorPort ids;

    public SyncConflictService(SyncConflictPort conflicts, SettingsPort settings, ClockPort clock,
            IdGeneratorPort ids) {
        this.conflicts = conflicts;
        this.settings = settings;
        this.clock = clock;
        this.ids = ids;
    }

    @Override
    public void record(UUID userId, String entityType, UUID entityId, Map<String, Object> losingVersion) {
        Instant now = clock.now();
        conflicts.insert(new NewConflict(ids.newId(), userId, entityType, entityId, losingVersion, now,
                now.plus(Duration.ofDays(settings.requiredInt(RETENTION_DAYS)))));
    }

    @Override
    public int purgeExpired() {
        return conflicts.deleteExpired(clock.now());
    }
}
