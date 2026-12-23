package com.pela.admin.application.port.in;

import com.pela.listening.application.port.in.ListeningClipAdminUseCase.ClipDetail;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase.PromptEdit;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase.PromptRow;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * UC-19 màn Kho đề: đề Writing (question_bank) và bài nghe (listening_clip, mỗi bài một mục). Sửa đề Writing thì
 * embed lại và hết hạn cache RAG sinh từ đề đó; Retire đề Writing hết hạn cache RAG (BR-25). Bài nghe sửa qua
 * /admin/listening/clips. Mọi thao tác ghi nhật ký (BR-35).
 */
public interface QuestionBankAdminUseCase {

    /**
     * {@code skill}: writing | listening. {@code status}: active | retired (listening: active = published).
     * {@code taskType}: chỉ Writing. {@code sort}: trường:asc|desc, trường theo từng kỹ năng (API-77).
     */
    record BankQuery(String skill, String status, String topic, String cefrLevel, String taskType, String q,
            String sort, int page, int limit) {
    }

    /**
     * {@code title}: nội dung đề Writing hoặc tiêu đề bài nghe. {@code durationSec}, {@code orderIndex},
     * {@code audioStatus} (ready | missing): chỉ bài nghe, đề Writing thì null.
     */
    record BankItem(UUID itemId, String skill, String title, String taskType, Integer minWords, Integer maxWords,
            String topic, String cefrLevel,
            String status, int questionCount, Integer durationSec, Integer orderIndex, String audioStatus,
            Instant createdAt, Instant retiredAt) {
    }

    record BankPage(List<BankItem> items, int page, int limit, long total) {
    }

    /** Đúng một trong {@code writing} / {@code listening} khác null. */
    record BankItemDetail(UUID itemId, String skill, PromptRow writing, ClipDetail listening) {
    }

    BankPage list(BankQuery query);

    BankItemDetail detail(UUID itemId);

    BankItemDetail update(UUID adminId, UUID itemId, PromptEdit edit);

    BankItemDetail retire(UUID adminId, UUID itemId);

    /** UC-19 E2 (C6, ADR 0012): tạo đề Writing thủ công; embedding cùng transaction, lỗi → 503 EMBEDDING_UNAVAILABLE. */
    Created create(UUID adminId, NewWritingPrompt prompt);

    record NewWritingPrompt(String text, String rubricHint, Integer minWords, Integer maxWords, String topic,
            String cefrLevel, String taskType) {
    }

    record Duplicate(UUID itemId, double similarity) {
    }

    record Created(BankItemDetail item, List<Duplicate> duplicates) {
    }
}
