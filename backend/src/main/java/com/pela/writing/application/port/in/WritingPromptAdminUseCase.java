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

    /** Trường sắp xếp được phép (API-77). */
    java.util.Set<String> SORT_FIELDS = java.util.Set.of("title", "taskType", "topic", "cefrLevel", "minWords",
            "createdAt");

    /** {@code taskType}: paragraph | email | essay. {@code sort}: trường:asc|desc; null = createdAt:desc. */
    record PromptFilter(String status, String topic, String cefrLevel, String taskType, String q, String sort,
            int page, int limit) {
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

    /** Đề mới đã kiểm (WritingPromptRules); {@code taskType}: paragraph | email | essay. */
    record NewPrompt(UUID questionId, String text, String taskType, String topic, String cefrLevel, Integer minWords,
            Integer maxWords, String rubricHint, UUID createdBy) {
    }

    PromptPage list(PromptFilter filter);

    /**
     * Kiểm đề mới theo luật chung với bản xem trước nhập tệp (WritingPromptRules, test vector
     * writing-import-cases.json). Sai → 422 VALIDATION_FAILED, details [{field, code}].
     */
    void validateNew(NewPrompt prompt);

    /** UC-19 E2: lưu đề active kèm embedding (BR-14, cùng transaction của người gọi). */
    PromptRow create(NewPrompt prompt, float[] embedding, String embeddingModel);

    /** id → chữ của đề Writing (nhãn đối tượng ở nhật ký, API-70); id không còn thì không có khoá. */
    java.util.Map<UUID, String> texts(java.util.Collection<UUID> questionIds);

    Optional<PromptRow> find(UUID questionId);

    /**
     * BR-14: đọc đề và khoá dòng tới hết transaction của người gọi. Hai Admin sửa / retire cùng một đề thì chạy lần lượt,
     * nên nội dung và embedding luôn được ghi theo cặp. Bắt buộc gọi trong transaction.
     */
    Optional<PromptRow> lock(UUID questionId);

    /** Ghi thay đổi đã kiểm; trả đề sau khi sửa. */
    PromptRow update(UUID questionId, PromptEdit edit);

    /** active → retired; false nếu đề đã retired. */
    boolean retire(UUID questionId, Instant at);

    /** Lỗi một trường theo WritingPromptRules (mã như writingImport). */
    record FieldIssue(String field, String code) {
    }

    /**
     * Kiểm một thẻ đề trong bản xem trước nhập tệp theo luật chung (không ném lỗi). {@code topics} rỗng = không kiểm
     * TOPIC_UNKNOWN.
     */
    List<FieldIssue> check(NewPrompt prompt, List<String> topics);

    /** Danh sách topic hợp lệ cho đề Writing (topic của mọi đề Writing trong kho), sắp theo tên. */
    List<String> topics();
}
