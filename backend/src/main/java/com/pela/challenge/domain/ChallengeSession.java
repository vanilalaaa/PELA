package com.pela.challenge.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** challenge_session + challenge_item. Mỗi learner tối đa một phiên mỗi ngày local (BR-5). */
public record ChallengeSession(UUID sessionId, UUID userId, ChallengeType type, LocalDate challengeDate,
        String status, Integer starsEarned, Instant generatedAt, Instant completedAt, List<ChallengeItem> items) {

    public static final String IN_PROGRESS = "in_progress";
    public static final String COMPLETED = "completed";

    public boolean isCompleted() {
        return COMPLETED.equals(status);
    }

    public int correctCount() {
        return (int) items.stream().filter(i -> Boolean.TRUE.equals(i.correct())).count();
    }

    /** Từ của các câu trả lời sai, mỗi từ một lần theo thứ tự câu ("Từ cần ôn lại"). */
    public static List<ReviewWord> reviewWords(List<ChallengeItem> items) {
        return items.stream().filter(i -> Boolean.FALSE.equals(i.correct()))
                .map(i -> new ReviewWord(i.question().vocabId(), i.question().word(), i.question().meaning()))
                .distinct().toList();
    }

    public record ReviewWord(UUID vocabId, String word, String meaning) {
    }

    public int answeredCount() {
        return (int) items.stream().filter(i -> i.answeredAt() != null).count();
    }
}
