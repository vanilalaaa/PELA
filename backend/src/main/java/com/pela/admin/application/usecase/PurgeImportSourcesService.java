package com.pela.admin.application.usecase;

import com.pela.admin.application.port.in.PurgeImportSourcesUseCase;
import com.pela.admin.application.port.out.ImportJobPort;
import com.pela.admin.application.port.out.ImportJobPort.StoredJob;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/** Xem {@link PurgeImportSourcesUseCase}. Cùng lúc dọn WAV nháp còn sót của job (DI-9). */
@Service
public class PurgeImportSourcesService implements PurgeImportSourcesUseCase {

    static final String RETENTION_DAYS = "import.source_retention_days";

    private static final Logger log = LoggerFactory.getLogger(PurgeImportSourcesService.class);

    /** Chờ lượt sinh audio còn dở lúc Admin huỷ ghi xong tệp rồi mới coi là đã dọn hết. */
    private static final Duration DRAFT_AUDIO_GRACE = Duration.ofMinutes(15);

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
        int purged = 0;
        // Đi tiếp từ job cuối của lô trước, kể cả khi nó lỗi: job lỗi không chặn các job phía sau
        List<StoredJob> due = jobs.sourcesToPurge(cutoff, null, batchSize);
        while (!due.isEmpty()) {
            for (StoredJob job : due) {
                if (purgeSource(job, now)) {
                    purged++;
                }
            }
            due = jobs.sourcesToPurge(cutoff, due.getLast().jobId(), batchSize);
        }
        if (purged > 0) {
            log.info("Purged import source files: jobs={}", purged);
        }
        return purged;
    }

    private boolean purgeSource(StoredJob job, Instant now) {
        if (!jobs.markSourceDeleted(job.jobId(), now)) {
            return false;
        }
        boolean draftsDeleted = cleaner.deleteDraftAudio(job.jobId());
        if ((job.file() == null || cleaner.deleteSource(job.file().path())) && draftsDeleted) {
            return true;
        }
        jobs.unmarkSourceDeleted(job.jobId());
        return false;
    }

    @Override
    public int purgeDraftAudio(int batchSize) {
        Instant now = clock.now();
        int purged = 0;
        Instant cutoff = now.minus(DRAFT_AUDIO_GRACE);
        List<UUID> due = jobs.draftAudioToPurge(cutoff, null, batchSize);
        while (!due.isEmpty()) {
            for (UUID jobId : due) {
                if (cleaner.deleteDraftAudio(jobId)) {
                    jobs.markDraftAudioDeleted(jobId, now);
                    purged++;
                }
            }
            due = jobs.draftAudioToPurge(cutoff, due.getLast(), batchSize);
        }
        return purged;
    }
}
