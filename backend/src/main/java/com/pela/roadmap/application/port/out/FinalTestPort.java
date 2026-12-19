package com.pela.roadmap.application.port.out;

import com.pela.roadmap.domain.FinalTestAttempt;
import com.pela.shared.domain.assessment.AttemptStatus;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** final_test_attempt, phần Final Test của topic_progress và answer_log context final_test. */
public interface FinalTestPort {

    Optional<FinalTestAttempt> findOpen(UUID userId, UUID topicId);

    Optional<FinalTestAttempt> find(UUID userId, UUID topicId, UUID attemptId);

    /** Mọi lượt của Topic, mới nhất trước. */
    List<FinalTestAttempt> list(UUID userId, UUID topicId);

    /** false nếu trùng lượt (đã có lượt cùng số hoặc đang có lượt mở). */
    boolean insert(FinalTestAttempt attempt);

    boolean finish(UUID attemptId, AttemptStatus status, int score, boolean passed, Instant submittedAt);

    void logAnswers(UUID userId, UUID attemptId, List<LoggedAnswer> answers);

    int countCorrect(UUID userId, UUID attemptId);

    /** vocab_id đã trả lời sai (hoặc không trả lời được ghi) của lượt. */
    List<UUID> missedVocab(UUID userId, UUID attemptId);

    void completeTopic(UUID userId, UUID topicId, Instant at);

    /** K6: số Topic đã phát hành của {@code level} mà learner chưa completed. */
    int countUnfinishedPublishedTopics(UUID userId, com.pela.shared.domain.CefrLevel level);

    /** BR-20: trượt lượt cuối của chu kỳ - khoá Final Test, bộ đếm sao về 0. */
    void lockTopic(UUID userId, UUID topicId, Instant at);

    /** Mở Topic kế (available) nếu chưa có tiến độ. */
    void openTopic(UUID userId, UUID topicId);

    record LoggedAnswer(UUID answerId, UUID vocabId, String questionType, Object payload, String userAnswer,
            boolean correct, Instant answeredAt) {
    }
}
