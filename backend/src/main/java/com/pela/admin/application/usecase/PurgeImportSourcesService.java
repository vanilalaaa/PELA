package com.pela.admin.application.usecase;

import com.pela.admin.application.port.in.PurgeImportSourcesUseCase;
import com.pela.admin.application.port.out.ImportJobPort;
import com.pela.admin.application.port.out.ImportJobPort.StoredJob;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/** Xem {@link PurgeImportSourcesUseCase}. Cùng lúc dọn WAV nháp còn sót của job (DI-9). */
@Service
public class PurgeImportSourcesService implements PurgeImportSourcesUseCase {

    static final String RETENTION_DAYS = "import.source_retention_days";

    private static final Logger log = LoggerFactory.getLogger(PurgeImportSourcesService.class);

    private final ImportJobPort jobs;
    private final ImportFileCleaner cleaner;
    private final SettingsPort settings;
    private final ClockPort clock;

    public PurgeImportSourcesService(ImportJobPort jobs, ImportFileCleaner cleaner, SettingsPort settings,
            ClockPort clock) {
        this.jobs = jobs;
        this.cleaner = cleaner;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public int purgeExpired(int batchSize) {
        Instant now = clock.now();
        Instant cutoff = now.minus(Duration.ofDays(settings.requiredInt(RETENTION_DAYS)));
        List<StoredJob> due = jobs.sourcesToPurge(cutoff, batchSize);
        int purged = 0;
        for (StoredJob job : due) {
            if (!jobs.markSourceDeleted(job.jobId(), now)) {
                continue;
            }
            cleaner.deleteDraftAudio(job.jobId());
            if (job.file() == null || cleaner.deleteSource(job.file().path())) {
                purged++;
            } else {
                jobs.unmarkSourceDeleted(job.jobId());
            }
        }
        if (purged > 0) {
            log.info("Purged import source files: jobs={}", purged);
        }
        return purged;
    }
}
