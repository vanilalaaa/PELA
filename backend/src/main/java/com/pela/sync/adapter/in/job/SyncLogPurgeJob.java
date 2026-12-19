package com.pela.sync.adapter.in.job;

import com.pela.sync.application.port.in.PurgeSyncLogUseCase;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** DI-2: dọn sync_log và dấu xoá quá hạn giữ. */
@Component
public class SyncLogPurgeJob {

    private final PurgeSyncLogUseCase logs;

    public SyncLogPurgeJob(PurgeSyncLogUseCase logs) {
        this.logs = logs;
    }

    @Scheduled(cron = "${pela.jobs.sync-log-purge-cron:0 50 3 * * *}")
    public void run() {
        logs.purgeExpired();
    }
}
