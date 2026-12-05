package com.pela.writing.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * UC-10: bài nháp Writing trên server và lịch sử bài đã nộp. Nháp là writing_submission ở trạng thái draft, id do
 * client sinh; nộp nháp bằng POST /practice/writing/submissions với submissionId = draftId. Nháp không trừ lượt chấm
 * (BR-29); hết lượt khi nộp thì bài được giữ lại dạng nháp.
 */
public interface WritingDraftUseCase {

    record DraftCommand(UUID draftId, String promptSource, UUID promptQuestionId, UUID ragCacheId, String text) {

        @Override
        public String toString() {
            return "DraftCommand[" + draftId + ", " + promptSource + "]";
        }
    }

    record DraftView(UUID draftId, String promptSource, UUID promptQuestionId, UUID ragCacheId, String promptText,
            String text, int wordCount, Instant createdAt, Instant updatedAt) {
    }

    record CreateResult(DraftView draft, boolean created) {
    }

    record HistoryItem(UUID submissionId, String status, String promptSource, String promptText, int wordCount,
            Integer score, Integer starsEarned, Instant submittedAt, Instant gradedAt) {
    }

    record HistoryPage(List<HistoryItem> items, int page, int limit, long total) {
    }

    record DismissResult(UUID suggestionId, String status) {
    }

    /** Idempotent theo draftId: đã có thì trả bản hiện có, không ghi đè. */
    CreateResult create(UUID userId, DraftCommand command);

    DraftView update(UUID userId, UUID draftId, String text);

    List<DraftView> drafts(UUID userId);

    /** Bài đã nộp (không gồm nháp), mới nhất trước. */
    HistoryPage history(UUID userId, int page, int limit);

    /** suggested → dismissed; đã dismissed thì trả nguyên trạng. */
    DismissResult dismissSuggestion(UUID userId, UUID suggestionId);
}
