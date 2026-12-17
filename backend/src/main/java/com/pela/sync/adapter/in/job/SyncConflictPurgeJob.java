package com.pela.sync.adapter.in.job;

import com.pela.sync.application.port.in.PurgeSyncConflictsUseCase;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** DI-4: dọn bản thua quá hạn giữ. */
@Component
public class SyncConflictPurgeJob {

    private final PurgeSyncConflictsUseCase conflicts;

    public SyncConflictPurgeJob(PurgeSyncConflictsUseCase conflicts) {
        this.conflicts = conflicts;
    }

    @Scheduled(cron = "${pela.jobs.sync-conflict-purge-cron:0 45 3 * * *}")
    public void run() {
        conflicts.purgeExpired();
    }
}
