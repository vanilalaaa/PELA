package com.pela.challenge.application.port.in;

import com.pela.challenge.domain.ChallengeSession;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** UC-08, UC-09, UC-21, UC-22: Daily / Weekly Challenge sinh theo luật, không gọi AI. */
public interface ChallengeUseCase {

    /** Lấy hoặc sinh Daily Challenge của hôm nay (idempotent, BR-5). */
    ChallengeSession daily(UUID userId);

    /** Lấy hoặc sinh Weekly Challenge (chỉ Chủ nhật theo giờ local). */
    ChallengeSession weekly(UUID userId);

    CompletedChallenge complete(UUID userId, UUID sessionId, List<Answer> answers);

    record Answer(UUID itemId, String answer, Instant answeredAt) {
    }

    record CompletedChallenge(UUID sessionId, String type, int correctCount, int totalCount, int starsEarned,
            int maxStars, int currentStreak, int reviewCardsUpdated, List<UUID> newBadgeIds,
            List<UUID> unlockedTopicIds) {
    }
}
