package com.pela.admin.adapter.in.job;

import com.pela.admin.application.port.in.PurgeImportSourcesUseCase;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** DI-9: xoá tệp nguồn của job nhập quá import.source_retention_days ngày (mặc định 04:30 mỗi ngày). */
@Component
public class ImportSourcePurgeJob {

    private static final int BATCH = 200;

    private final PurgeImportSourcesUseCase purge;

    public ImportSourcePurgeJob(PurgeImportSourcesUseCase purge) {
        this.purge = purge;
    }

    @Scheduled(cron = "${pela.jobs.import-source-purge-cron:0 30 4 * * *}")
    public void run() {
        while (purge.purgeExpired(BATCH) == BATCH) {
            // còn nữa thì chạy tiếp lô sau
        }
    }
}
