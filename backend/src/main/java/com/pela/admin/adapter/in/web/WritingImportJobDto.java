package com.pela.admin.adapter.in.web;

import com.pela.admin.application.port.in.WritingImportJobUseCase.WritingJobView;
import com.pela.admin.domain.WritingImportItem;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** API-35: job writing_file (thẻ đề {@code items}, lỗi/cảnh báo theo thẻ {@code warnings}). */
public record WritingImportJobDto(UUID jobId, String kind, String status, int attempts, String error, Instant createdAt,
        Instant finishedAt, String fileName, List<Item> items, List<Warning> warnings, List<UUID> savedItemIds) {

    /** {@code edited} và {@code duplicates} do server tính; client gửi lên thì bị bỏ qua. */
    public record Item(String text, String scoringNote, String noteSource, Integer minWords, Integer maxWords,
            String topic, String cefrLevel, String questionType, List<DuplicateDto> duplicates, Boolean edited) {

        WritingImportItem toDomain() {
            return new WritingImportItem(text, scoringNote, noteSource, minWords, maxWords, topic, cefrLevel,
                    questionType, List.of());
        }
    }

    public record DuplicateDto(UUID itemId, double similarity) {
    }

    public record Warning(Integer itemIndex, String field, String code, String message) {
    }

    static WritingImportJobDto of(WritingJobView v) {
        List<Item> items = new ArrayList<>();
        for (int i = 0; i < v.items().size(); i++) {
            WritingImportItem it = v.items().get(i);
            items.add(new Item(it.text(), it.scoringNote(), it.noteSource(), it.minWords(), it.maxWords(), it.topic(),
                    it.cefrLevel(), it.questionType(),
                    it.duplicates().stream().map(d -> new DuplicateDto(d.itemId(), d.similarity())).toList(),
                    i < v.edited().size() && Boolean.TRUE.equals(v.edited().get(i))));
        }
        return new WritingImportJobDto(v.jobId(), v.kind(), v.status(), v.attempts(), v.error(), v.createdAt(),
                v.finishedAt(), v.fileName(), items,
                v.warnings().stream().map(w -> new Warning(w.itemIndex(), w.field(), w.code(), w.message())).toList(),
                v.savedItemIds());
    }
}
