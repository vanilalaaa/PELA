package com.pela.writing.application.port.in;

import com.pela.writing.application.port.in.WritingQueryUseCase.CategoryCount;
import com.pela.writing.application.port.in.WritingQueryUseCase.ScorePoint;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * UC-10: bài nháp Writing trên server và lịch sử bài đã nộp. Nháp là writing_submission ở trạng thái draft, id do
 * client sinh; nộp nháp bằng POST /practice/writing/submissions với submissionId = draftId. Nháp không trừ lượt chấm
 * (BR-29); hết lượt khi nộp thì bài được giữ lại dạng nháp.
 */
public interface WritingDraftUseCase {

    record DraftCommand(UUID draftId, String promptSource, UUID promptQuestionId, UUID ragCacheId, String title,
            String text) {

        @Override
        public String toString() {
            return "DraftCommand[" + draftId + ", " + promptSource + "]";
        }
    }

    /** @param title tiêu đề learner đã đặt; null = chưa đặt (khác lịch sử, không tự lấy từ đầu bài) */
    record DraftView(UUID draftId, String promptSource, UUID promptQuestionId, UUID ragCacheId, String promptText,
            String title, String text, int wordCount, Instant createdAt, Instant updatedAt) {
    }

    record CreateResult(DraftView draft, boolean created) {
    }

    /** {@code conflict}: đã ghi đè một bản mới hơn bản client từng thấy (K31). */
    record UpdateResult(DraftView draft, boolean conflict) {
    }

    record HistoryItem(UUID submissionId, String status, String promptSource, String promptText, String title,
            String excerpt, int wordCount,
            Integer score, Integer starsEarned, Instant submittedAt, Instant gradedAt) {
    }

    /** {@code scoreTrend}, {@code topIssueCategories} (Writing.History.List) tính trên mọi bài, không theo trang. */
    record HistoryPage(List<HistoryItem> items, int page, int limit, long total, List<ScorePoint> scoreTrend,
            List<CategoryCount> topIssueCategories) {
    }

    record DismissResult(UUID suggestionId, String status) {
    }

    /** Idempotent theo draftId: đã có thì trả bản hiện có, không ghi đè. */
    CreateResult create(UUID userId, DraftCommand command);

    /**
     * K31 (ADR 0011): bản ghi sau thắng theo giờ server. Bản trên server mới hơn {@code baseUpdatedAt} thì vẫn ghi đè và
     * giữ bản cũ ở sync_conflict. Nội dung không đổi thì không ghi gì. {@code title} null = giữ tiêu đề, rỗng = bỏ.
     */
    UpdateResult update(UUID userId, UUID draftId, String title, String text, Instant baseUpdatedAt);

    enum DeleteResult { DELETED, CONFLICT, NOT_FOUND }

    /**
     * K32: idempotent; không có nháp thì không làm gì và trả NOT_FOUND. Nháp đã nộp → 409.
     *
     * @param baseUpdatedAt updatedAt client đã thấy: server có bản mới hơn thì vẫn xoá nhưng giữ bản đó ở sync_conflict và
     *     trả CONFLICT (K31, API-90); null = không so
     */
    DeleteResult delete(UUID userId, UUID draftId, Instant baseUpdatedAt);

    List<DraftView> drafts(UUID userId);

    /** Bài đã nộp (không gồm nháp), mới nhất trước. */
    HistoryPage history(UUID userId, int page, int limit);

    /** suggested → dismissed; đã dismissed thì trả nguyên trạng. */
    DismissResult dismissSuggestion(UUID userId, UUID suggestionId);
}
