package com.pela.admin.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pela.admin.application.port.out.ContentExtractionPort;
import com.pela.admin.application.port.out.ImportJobPort;
import com.pela.admin.application.port.out.ImportJobPort.StoredJob;
import com.pela.admin.application.port.out.ImportTriggerPort;
import com.pela.admin.application.port.out.WritingImportJobPort;
import com.pela.admin.application.port.out.WritingImportJobPort.Snapshot;
import com.pela.admin.application.port.out.WritingImportJobPort.StoredEmbedding;
import com.pela.admin.application.port.out.WritingImportJobPort.WritingPreview;
import com.pela.admin.domain.WritingImportItem;
import com.pela.admin.domain.WritingImportItem.Issue;
import com.pela.rag.application.port.in.EmbedWritingPromptUseCase;
import com.pela.rag.application.port.in.FindDuplicateWritingPromptsUseCase;
import com.pela.rag.application.port.in.FindDuplicateWritingPromptsUseCase.ImportCheck;
import com.pela.shared.application.port.out.AdminAuditPort;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.StoragePort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.application.usecase.AiRetry;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/** Sửa và kiểm lại bản xem trước: đổi model embedding giữa chừng, job đổi trạng thái lúc ghi. */
class WritingImportJobServiceTest {

    private static final UUID ADMIN = UUID.randomUUID();
    private static final UUID JOB = UUID.randomUUID();
    private static final String UNAVAILABLE = "DUPLICATE_CHECK_UNAVAILABLE";

    private final ImportJobPort jobs = mock(ImportJobPort.class);
    private final WritingImportJobPort previews = mock(WritingImportJobPort.class);
    private final FindDuplicateWritingPromptsUseCase duplicates = mock(FindDuplicateWritingPromptsUseCase.class);
    private final WritingPromptAdminUseCase writing = mock(WritingPromptAdminUseCase.class);
    private final AdminAuditPort audit = mock(AdminAuditPort.class);
    private final TransactionPort tx = new TransactionPort() {
        @Override
        public <T> T inTransaction(Supplier<T> work) {
            return work.get();
        }
    };
    private final WritingImportJobService service = new WritingImportJobService(jobs, previews,
            mock(ImportTriggerPort.class), mock(ContentExtractionPort.class), duplicates,
            mock(EmbedWritingPromptUseCase.class), writing, mock(StoragePort.class), audit, tx,
            mock(SettingsPort.class), mock(IdGeneratorPort.class), mock(ClockPort.class), mock(AiRetry.class));

    @BeforeEach
    void setUp() {
        when(jobs.find(JOB)).thenReturn(Optional.of(new StoredJob(JOB, "writing_file", "preview_ready", null, 1, null,
                ADMIN, Instant.EPOCH, null, List.of(), List.of())));
        when(writing.topics()).thenReturn(List.of("Travel"));
        when(duplicates.duplicatesInFile(any())).thenReturn(Map.of());
        when(duplicates.recheck(any())).thenReturn(new ImportCheck(List.of(), List.of(new float[] {1f}), "model-new"));
        when(previews.replace(eq(JOB), any())).thenReturn(true);
    }

    @Test
    void unavailableWarningStaysWhileAnotherCardHasAnEmbeddingOfTheOldModel() {
        preview(null, new StoredEmbedding("Two", new float[] {1f}, "model-old"));

        service.recheck(ADMIN, JOB, 0);

        assertThat(replaced().issues()).extracting(Issue::code).contains(UNAVAILABLE);
    }

    @Test
    void unavailableWarningGoesWhenEveryCardUsesTheCurrentModel() {
        preview(null, new StoredEmbedding("Two", new float[] {1f}, "model-new"));

        service.recheck(ADMIN, JOB, 0);

        assertThat(replaced().issues()).extracting(Issue::code).doesNotContain(UNAVAILABLE);
    }

    @Test
    void editAndRecheckFailWhenThePreviewWasNotWritten() {
        preview(null, null);
        when(previews.replace(eq(JOB), any())).thenReturn(false);

        assertThatThrownBy(() -> service.updatePreview(ADMIN, JOB, List.of(item("One"))))
                .isInstanceOf(ConflictException.class);
        assertThatThrownBy(() -> service.recheck(ADMIN, JOB, 0)).isInstanceOf(ConflictException.class);
        verify(audit, never()).record(any(), anyString(), anyString(), anyString(), any());
    }

    private void preview(StoredEmbedding first, StoredEmbedding second) {
        List<WritingImportItem> items = List.of(item("One"), item("Two"));
        Snapshot snapshot = new Snapshot(new WritingPreview(items, items, Arrays.asList(first, second),
                List.of(new Issue(null, "text", UNAVAILABLE, "down")), List.of()), "v1");
        when(previews.snapshot(JOB)).thenReturn(Optional.of(snapshot));
        when(previews.lockPreviewReady(JOB)).thenReturn(Optional.of(snapshot));
    }

    private WritingPreview replaced() {
        ArgumentCaptor<WritingPreview> saved = ArgumentCaptor.forClass(WritingPreview.class);
        verify(previews).replace(eq(JOB), saved.capture());
        return saved.getValue();
    }

    private static WritingImportItem item(String text) {
        return new WritingImportItem(text, "", WritingImportItem.NOTE_FROM_FILE, 50, 100, "Travel", "A1", "paragraph",
                List.of());
    }
}
