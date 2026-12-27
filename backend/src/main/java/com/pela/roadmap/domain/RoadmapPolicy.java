package com.pela.roadmap.domain;

import com.pela.shared.domain.CefrLevel;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Trạng thái Topic, Lesson và Final Test của learner (Roadmap.Structure.Sequence, BR-20). Topic mở tuần tự: Topic đầu
 * của cấp hiện tại mở sẵn, Topic sau mở khi Final Test Topic trước đạt. Lesson trong Topic mở tuần tự; Lesson đã học
 * làm lại được, kể cả khi Topic đang khoá Final Test. Final Test mở khi mọi Lesson của Topic đã hoàn thành.
 */
public final class RoadmapPolicy {

    public static final String AVAILABLE = "available";
    public static final String IN_PROGRESS = "in_progress";
    public static final String COMPLETED = "completed";
    public static final String LOCKED = "locked";
    public static final String NOT_STARTED = "not_started";

    private RoadmapPolicy() {
    }

    public record FinalTestConfig(int questionCount, int maxAttemptsFirstCycle, int unlockStars, double passPercent) {
    }

    public record LessonView(UUID lessonId, int orderIndex, int newWordCount, String status, Integer starsEarned,
            Integer progressPassed, Integer progressTotal) {
    }

    public record FinalTestView(String status, String lockReason, int unlockCycle, int attemptsUsed,
            int attemptsAllowed, int questionCount, int starsEarnedSinceLock, int starsRequiredToUnlock,
            double passPercent) {
    }

    public record TopicView(UUID topicId, CefrLevel level, String name, int orderIndex, String status,
            String lockReason, List<LessonView> lessons, FinalTestView finalTest) {

        public boolean isOpen() {
            return !LOCKED.equals(status) || "final_test_failed".equals(lockReason);
        }
    }

    /** Số lượt Final Test được phép trong chu kỳ: chu kỳ 1 tối đa {@code max}, mỗi chu kỳ mở lại đúng 1 lượt (ADR 0007). */
    public static int attemptsAllowed(int unlockCycle, int maxAttemptsFirstCycle) {
        return unlockCycle <= 1 ? maxAttemptsFirstCycle : 1;
    }

    /**
     * @param topics          Topic đã phát hành của {@code level}, theo order_index
     * @param attemptsInCycle topicId → số lượt Final Test đã dùng trong chu kỳ hiện tại
     */
    public static List<TopicView> topics(CefrLevel level, CefrLevel currentLevel, List<RoadmapTopic> topics,
            Map<UUID, List<RoadmapLesson>> lessonsByTopic, Map<UUID, TopicProgress> topicRows,
            Map<UUID, LessonProgress> lessonRows, Map<UUID, Integer> attemptsInCycle, FinalTestConfig config) {
        List<TopicView> views = new ArrayList<>();
        boolean previousCompleted = true;
        for (RoadmapTopic t : topics) {
            TopicProgress row = topicRows.get(t.topicId());
            String status;
            String lockReason = null;
            if (currentLevel == null || level.isAbove(currentLevel)) {
                status = LOCKED;
                lockReason = "level_locked";
            } else if (row != null) {
                status = row.status();
                if (LOCKED.equals(status)) {
                    lockReason = "final_test_failed";
                }
            } else if (level.isBelow(currentLevel)) {
                // Cấp dưới đã hoàn thành khi xếp lớp / lên cấp (BR-19, BR-28)
                status = COMPLETED;
            } else if (previousCompleted) {
                status = AVAILABLE;
            } else {
                status = LOCKED;
                lockReason = "previous_topic";
            }
            List<LessonView> lessons = lessons(lessonsByTopic.getOrDefault(t.topicId(), List.of()), status, lockReason,
                    lessonRows);
            views.add(new TopicView(t.topicId(), level, t.name(), t.orderIndex(), status, lockReason, lessons,
                    finalTest(status, lockReason, row, lessons, attemptsInCycle.getOrDefault(t.topicId(), 0), config)));
            previousCompleted = COMPLETED.equals(status);
        }
        return views;
    }

    private static List<LessonView> lessons(List<RoadmapLesson> lessons, String topicStatus, String topicLockReason,
            Map<UUID, LessonProgress> rows) {
        boolean topicClosed = LOCKED.equals(topicStatus) && !"final_test_failed".equals(topicLockReason);
        List<LessonView> views = new ArrayList<>();
        boolean previousCompleted = true;
        for (RoadmapLesson l : lessons) {
            LessonProgress p = rows.get(l.lessonId());
            boolean completed = p != null && COMPLETED.equals(p.status());
            String status;
            if (topicClosed) {
                status = LOCKED;
            } else if (completed) {
                status = COMPLETED;
            } else if (p != null && IN_PROGRESS.equals(p.status())) {
                status = IN_PROGRESS;
            } else if (previousCompleted || COMPLETED.equals(topicStatus)) {
                status = NOT_STARTED;
            } else {
                status = LOCKED;
            }
            views.add(new LessonView(l.lessonId(), l.orderIndex(), l.newWordCount(), status,
                    p == null ? null : p.starsEarned(), p == null ? null : p.passed(), p == null ? null : p.total()));
            previousCompleted = completed;
        }
        return views;
    }

    private static FinalTestView finalTest(String topicStatus, String lockReason, TopicProgress row,
            List<LessonView> lessons, int attemptsUsed, FinalTestConfig config) {
        int cycle = row == null ? 1 : row.unlockCycle();
        int allowed = attemptsAllowed(cycle, config.maxAttemptsFirstCycle());
        int stars = row == null ? 0 : row.starsSinceLock();
        String status;
        String reason = null;
        if (COMPLETED.equals(topicStatus)) {
            status = "passed";
        } else if (LOCKED.equals(topicStatus)) {
            status = LOCKED;
            reason = lockReason;
        } else if (!lessons.isEmpty() && lessons.stream().allMatch(l -> COMPLETED.equals(l.status()))) {
            status = AVAILABLE;
        } else {
            status = LOCKED;
            reason = "lessons_incomplete";
        }
        return new FinalTestView(status, reason, cycle, attemptsUsed, allowed, config.questionCount(), stars,
                config.unlockStars(), config.passPercent());
    }
}
