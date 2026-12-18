package com.pela.roadmap.application.port.out;

import com.pela.roadmap.domain.LessonGrading.WrongItem;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/** lesson_session, lesson_progress, topic_progress (phần Lesson) và answer_log context lesson. */
public interface LessonSessionPort {

    record StoredSession(UUID sessionId, UUID userId, UUID lessonId, int correctCount, int totalCount, int stars,
            int previousBest, int starsAdded, int errorWordCount, Instant completedAt) {
    }

    record LoggedAnswer(UUID answerId, UUID vocabId, String questionType, Object payload, String userAnswer,
            int attemptNo, boolean correct, Instant answeredAt) {
    }

    Optional<StoredSession> find(UUID userId, UUID sessionId);

    /** Sao cao nhất của các phiên đã lưu (0 nếu chưa có). */
    /**
     * Giữ khoá (learner, Lesson) tới hết transaction: hai phiên nộp song song phải lần lượt đọc kết quả tốt nhất
     * rồi mới cộng sao (BR-36).
     */
    void lockLesson(UUID userId, UUID lessonId);

    int bestStars(UUID userId, UUID lessonId);

    /** false nếu session_id đã có (gửi trùng). */
    boolean insert(StoredSession session, Instant startedAt, List<WrongItem> wrongItems, Set<UUID> errorVocabIds);

    void markLessonCompleted(UUID userId, UUID lessonId, int stars, int correct, int total, Instant at);

    void saveResumeState(UUID userId, UUID lessonId, String resumeStateJson);

    /** Topic chưa có tiến độ hoặc đang available thì thành in_progress. */
    void markTopicStarted(UUID userId, UUID topicId);

    void logAnswers(UUID userId, UUID lessonId, List<LoggedAnswer> answers);

    /** Câu sai của phiên gần nhất. */
    Optional<LatestWrong> latestWrongItems(UUID userId, UUID lessonId);

    record LatestWrong(UUID sessionId, Instant completedAt, List<WrongItem> items) {
    }
}
