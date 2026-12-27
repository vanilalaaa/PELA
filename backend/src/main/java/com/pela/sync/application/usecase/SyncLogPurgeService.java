package com.pela.sync.application.usecase;

import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.sync.application.port.in.PurgeSyncLogUseCase;
import com.pela.sync.application.port.out.SyncChangePort;
import com.pela.sync.application.port.out.SyncLogPort;
import java.time.Duration;
import java.time.Instant;
import org.springframework.stereotype.Service;

@Service
public class SyncLogPurgeService implements PurgeSyncLogUseCase {

    static final String LOG_RETENTION_DAYS = "sync.log_retention_days";

    private final SyncLogPort logs;
    private final SyncChangePort changes;
    private final SettingsPort settings;
    private final ClockPort clock;

    public SyncLogPurgeService(SyncLogPort logs, SyncChangePort changes, SettingsPort settings, ClockPort clock) {
        this.logs = logs;
        this.changes = changes;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public int purgeExpired() {
        Instant now = clock.now();
        return logs.deleteBefore(now.minus(Duration.ofDays(settings.requiredInt(LOG_RETENTION_DAYS))))
                + changes.deleteTombstonesBefore(now.minus(
                        Duration.ofDays(settings.requiredInt(SyncPullService.TOMBSTONE_RETENTION_DAYS))));
    }
}
