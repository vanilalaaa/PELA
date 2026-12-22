package com.pela.admin.adapter.in.job;

import com.pela.admin.application.port.in.PurgeImportSourcesUseCase;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * DI-9: xoá tệp nguồn của job nhập quá import.source_retention_days ngày (mặc định 04:30 mỗi ngày) và WAV nháp còn sót của
 * job đã lưu hoặc huỷ (15 phút một lần).
 */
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

    @Scheduled(fixedDelayString = "${pela.jobs.import-draft-audio-purge-delay:PT15M}")
    public void purgeDraftAudio() {
        while (purge.purgeDraftAudio(BATCH) == BATCH) {
            // còn nữa thì chạy tiếp lô sau
        }
    }
}
