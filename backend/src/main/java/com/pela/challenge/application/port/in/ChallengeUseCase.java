package com.pela.challenge.application.port.in;

import com.pela.challenge.domain.ChallengeSession;
import com.pela.roadmap.application.port.in.VocabularyCatalogUseCase.WordDetail;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** UC-08, UC-09, UC-21, UC-22: Daily / Weekly Challenge sinh theo luật, không gọi AI. */
public interface ChallengeUseCase {

    /**
     * Lấy hoặc sinh Daily Challenge của hôm nay (idempotent, BR-5). Chủ nhật đủ từ cho Weekly → 409 WEEKLY_TODAY;
     * không đủ (K9) thì trả Daily.
     */
    OpenedChallenge daily(UUID userId);

    /**
     * Lấy hoặc sinh Weekly Challenge (chỉ Chủ nhật theo giờ local). K9: không đủ từ thì phiên hôm đó là Daily
     * ({@code type = daily}).
     */
    OpenedChallenge weekly(UUID userId);

    /** Mọi câu phải có đáp án, nếu không → 422 CHALLENGE_INCOMPLETE và không ghi gì. Nộp lại trả kết quả đã lưu (K10). */
    CompletedChallenge complete(UUID userId, UUID sessionId, List<Answer> answers);

    /**
     * K36 (ADR 0014): nộp phiên làm offline, cùng cách chấm với {@link #complete}. {@code completedAt} quá
     * {@code sync.offline_max_age_days} → 422 OFFLINE_SESSION_EXPIRED; ở tương lai hoặc phiên do app sinh không hợp lệ →
     * 422 OFFLINE_SESSION_INVALID. Phiên đã nộp, hoặc ngày đó đã có phiên khác hoàn thành (BR-5) → kết quả của phiên đã
     * có với {@code alreadyCompleted = true}.
     */
    CompletedChallenge completeOffline(UUID userId, OfflineCommand command);

    /** @param words thông tin giải thích theo vocabId (API-59); từ không còn trong kho thì không có */
    record OpenedChallenge(ChallengeSession session, Map<UUID, WordDetail> words) {
    }

    /**
     * @param offlineSession phiên do app sinh lúc offline; null khi phiên lấy từ server
     * @param countStreak    false = giờ làm bài bất thường, không nối streak
     */
    record OfflineCommand(UUID sessionId, Instant completedAt, List<Answer> answers, OfflineSession offlineSession,
            boolean countStreak) {
    }

    record OfflineSession(String type, LocalDate challengeDate, List<OfflineItem> items) {
    }

    record OfflineItem(UUID itemId, int position, UUID vocabId, String type, String direction, String source,
            String prompt, List<String> options) {
    }

    record Answer(UUID itemId, String answer, Instant answeredAt) {
    }

    /** @param reviewWords từ của các câu trả lời sai (API-60) */
    record CompletedChallenge(UUID sessionId, String type, int correctCount, int totalCount, int starsEarned,
            int maxStars, int currentStreak, int reviewCardsUpdated, List<UUID> newBadgeIds,
            List<UUID> unlockedTopicIds, boolean alreadyCompleted, List<ChallengeSession.ReviewWord> reviewWords) {
    }
}
