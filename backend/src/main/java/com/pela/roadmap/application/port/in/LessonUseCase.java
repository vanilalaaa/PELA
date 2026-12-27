package com.pela.roadmap.application.port.in;

import com.pela.roadmap.domain.LessonContent.Item;
import com.pela.roadmap.domain.LessonGrading.Attempt;
import com.pela.roadmap.domain.LessonGrading.WrongItem;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** UC-06 Lesson Practice (BR-16, BR-21, BR-23, BR-36). */
public interface LessonUseCase {

    LessonDetail lesson(UUID userId, UUID lessonId);

    void saveProgress(UUID userId, UUID lessonId, String resumeStateJson);

    CompletedLesson complete(UUID userId, UUID lessonId, CompleteCommand command);

    LessonReview review(UUID userId, UUID lessonId);

    record LessonDetail(UUID lessonId, UUID topicId, String topicName, int topicOrder, int lessonOrder,
            int lessonCount, String status, Integer bestStars, int maxIncorrectAttempts, List<StarBand> starBands,
            List<Item> items) {
    }

    record StarBand(double minPercent, int stars) {
    }

    /** @param countStreak false = giờ làm bài offline bất thường, không nối streak (K36) */
    record CompleteCommand(UUID sessionId, Instant startedAt, Instant completedAt, List<Attempt> answers,
            boolean countStreak) {

        public CompleteCommand(UUID sessionId, Instant startedAt, Instant completedAt, List<Attempt> answers) {
            this(sessionId, startedAt, completedAt, answers, true);
        }
    }

    record CompletedLesson(UUID sessionId, UUID lessonId, int correctCount, int totalCount, int starsEarned,
            int previousBest, int starsAdded, int errorWordCount, int currentStreak, List<UUID> newBadgeIds,
            List<UUID> unlockedTopicIds, boolean duplicate) {
    }

    record LessonReview(UUID sessionId, Instant completedAt, List<WrongItem> items) {
    }
}
