package com.pela.admin.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import com.pela.admin.application.port.out.ImportJobPort;
import com.pela.admin.application.port.out.ImportJobPort.SourceFile;
import com.pela.admin.application.port.out.ImportJobPort.StoredJob;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.StoragePort;
import com.pela.support.MutableClock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** DI-9: dọn tệp nguồn và WAV nháp; Storage lỗi thì để lại cho lần chạy sau. */
class ImportCleanupTest {

    private static final Instant NOW = Instant.parse("2026-12-22T03:00:00Z");
    private static final String BUCKET = StoragePort.IMPORTS_BUCKET;

    private final ImportJobPort jobs = mock(ImportJobPort.class);
    private final StoragePort storage = mock(StoragePort.class);
    private final SettingsPort settings = mock(SettingsPort.class);
    private final PurgeImportSourcesService service = new PurgeImportSourcesService(jobs, new ImportFileCleaner(storage),
            settings, new MutableClock(NOW));
    private final UUID job = UUID.randomUUID();
    private final String folder = "jobs/" + job;

    @BeforeEach
    void setUp() {
        when(settings.requiredInt("import.source_retention_days")).thenReturn(90);
        when(jobs.sourcesToPurge(NOW.minus(Duration.ofDays(90)), null, 10)).thenReturn(List.of(new StoredJob(job,
                "listening_csv", "failed", new SourceFile("jobs/x/source.csv", 1, "a.csv"), 1, null, null, NOW, NOW,
                List.of(), List.of())));
        when(jobs.markSourceDeleted(job, NOW)).thenReturn(true);
        when(storage.list(BUCKET, folder)).thenReturn(List.of(folder + "/clip-0.wav", folder + "/source.csv"));
    }

    @Test
    void expiredSourceIsDeletedAfterBeingMarked() {
        assertThat(service.purgeExpired(10)).isEqualTo(1);
        verify(storage).delete(BUCKET, "jobs/x/source.csv");
        verify(storage).delete(BUCKET, folder + "/clip-0.wav");
        verify(jobs, never()).unmarkSourceDeleted(any());
    }

    @Test
    void jobReprocessedMeanwhileKeepsItsFile() {
        when(jobs.markSourceDeleted(job, NOW)).thenReturn(false);
        assertThat(service.purgeExpired(10)).isZero();
        verifyNoMoreInteractions(storage);
    }

    @Test
    void storageFailureOnEitherFileIsRetriedNextTime() {
        doThrow(new StoragePort.StorageException("down", null)).when(storage).delete(BUCKET, "jobs/x/source.csv");
        assertThat(service.purgeExpired(10)).isZero();
        verify(jobs).unmarkSourceDeleted(job);

        reset(storage);
        when(storage.list(anyString(), anyString())).thenThrow(new StoragePort.StorageException("down", null));
        assertThat(service.purgeExpired(10)).isZero();
        verify(jobs, times(2)).unmarkSourceDeleted(job);
    }

    /** Cả lô đầu lỗi thì lô sau vẫn được dọn trong cùng lần chạy. */
    @Test
    void failingJobsDoNotBlockTheOnesBehindThem() {
        UUID behind = UUID.randomUUID();
        when(jobs.sourcesToPurge(NOW.minus(Duration.ofDays(90)), job, 10)).thenReturn(List.of(new StoredJob(behind,
                "writing_file", "saved", new SourceFile("jobs/y/source.txt", 1, "b.txt"), 1, null, null, NOW, NOW,
                List.of(), List.of())));
        when(jobs.markSourceDeleted(behind, NOW)).thenReturn(true);
        doThrow(new StoragePort.StorageException("down", null)).when(storage).delete(BUCKET, "jobs/x/source.csv");
        assertThat(service.purgeExpired(10)).isEqualTo(1);
        verify(jobs).unmarkSourceDeleted(job);
        verify(storage).delete(BUCKET, "jobs/y/source.txt");

        when(jobs.draftAudioToPurge(NOW.minus(Duration.ofMinutes(15)), null, 10)).thenReturn(List.of(job));
        when(jobs.draftAudioToPurge(NOW.minus(Duration.ofMinutes(15)), job, 10)).thenReturn(List.of(behind));
        doThrow(new StoragePort.StorageException("down", null)).when(storage).delete(BUCKET, folder + "/clip-0.wav");
        assertThat(service.purgeDraftAudio(10)).isEqualTo(1);
        verify(jobs).markDraftAudioDeleted(behind, NOW);
    }

    @Test
    void draftAudioIsMarkedOnlyWhenEverythingWasDeleted() {
        when(jobs.draftAudioToPurge(NOW.minus(Duration.ofMinutes(15)), null, 10)).thenReturn(List.of(job));
        doThrow(new StoragePort.StorageException("down", null)).when(storage).delete(BUCKET, folder + "/clip-0.wav");
        assertThat(service.purgeDraftAudio(10)).isZero();
        verify(jobs, never()).markDraftAudioDeleted(any(), any());

        doNothing().when(storage).delete(anyString(), anyString());
        assertThat(service.purgeDraftAudio(10)).isEqualTo(1);
        verify(jobs).markDraftAudioDeleted(job, NOW);
        // Chỉ xoá WAV, không động tới tệp nguồn
        verify(storage, never()).delete(BUCKET, folder + "/source.csv");
    }
}
