package com.pela.writing.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * UC-19: đề Writing trong kho (question_bank, question_purpose = writing_prompt) cho màn Kho đề của Admin. Chỉ đọc/ghi
 * dữ liệu; embedding, cache RAG và nhật ký do module admin điều phối trong cùng transaction.
 */
public interface WritingPromptAdminUseCase {

    record PromptFilter(String status, String topic, String cefrLevel, String q, int page, int limit) {
    }

    record PromptRow(UUID questionId, String text, String taskType, String topic, String cefrLevel, Integer minWords,
            Integer maxWords, String rubricHint, String status, boolean hasEmbedding, String embeddingModel,
            Instant createdAt, Instant retiredAt) {
    }

    record PromptPage(List<PromptRow> items, int page, int limit, long total) {
    }

    /** Trường null = giữ nguyên. */
    record PromptEdit(String text, Integer minWords, Integer maxWords, String rubricHint) {
    }

    PromptPage list(PromptFilter filter);

    Optional<PromptRow> find(UUID questionId);

    /** Ghi thay đổi đã kiểm; trả đề sau khi sửa. */
    PromptRow update(UUID questionId, PromptEdit edit);

    /** active → retired; false nếu đề đã retired. */
    boolean retire(UUID questionId, Instant at);
}
