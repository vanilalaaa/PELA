package com.pela.writing.application.port.out;

import com.pela.writing.application.port.in.WritingDraftUseCase.DraftView;
import com.pela.writing.application.port.in.WritingDraftUseCase.HistoryItem;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** writing_submission (draft / đã nộp) và writing_vocab_suggestion cho nháp, lịch sử, bỏ qua từ gợi ý. */
public interface WritingDraftPort {

    record NewDraft(UUID draftId, UUID userId, String promptSource, UUID promptQuestionId, UUID ragCacheId,
            String promptText, String title, String excerpt, String text, int wordCount, Instant at) {
    }

    /** false nếu id đã tồn tại. */
    boolean insert(NewDraft draft);

    Optional<DraftView> draft(UUID userId, UUID draftId);

    /** Như {@link #draft} nhưng khoá dòng tới hết transaction. */
    Optional<DraftView> lockDraft(UUID userId, UUID draftId);

    /** Chỉ khi còn draft của đúng learner. */
    boolean delete(UUID userId, UUID draftId);

    /** Chỉ khi còn draft của đúng learner. */
    boolean updateText(UUID userId, UUID draftId, String title, String excerpt, String text, int wordCount, Instant at);

    List<DraftView> drafts(UUID userId);

    int countDrafts(UUID userId);

    List<HistoryItem> submitted(UUID userId, int offset, int limit);

    long countSubmitted(UUID userId);

    /** Trạng thái từ gợi ý của learner; rỗng nếu không có hoặc của người khác. */
    Optional<String> suggestionStatus(UUID userId, UUID suggestionId);

    boolean dismiss(UUID userId, UUID suggestionId);
}
