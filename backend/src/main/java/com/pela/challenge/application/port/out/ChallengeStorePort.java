package com.pela.challenge.application.port.out;

import com.pela.challenge.domain.ChallengeItem;
import com.pela.challenge.domain.ChallengeSession;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ChallengeStorePort {

    Optional<ChallengeSession> findByDate(UUID userId, LocalDate date);

    Optional<ChallengeSession> findById(UUID userId, UUID sessionId);

    /** false nếu learner đã có phiên của ngày đó (BR-5, UNIQUE (user_id, challenge_date)). */
    boolean insert(ChallengeSession session);

    /** Bỏ phiên còn dở của ngày đó để thay bằng phiên làm offline (ADR 0014). */
    void deleteInProgress(UUID userId, LocalDate date);

    /** in_progress → completed; false nếu đã hoàn thành (gửi trùng). */
    boolean complete(UUID sessionId, int stars, Instant completedAt);

    void saveAnswers(UUID sessionId, List<ChallengeItem> items);
}
