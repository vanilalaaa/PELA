package com.pela.roadmap.application.port.out;

import com.pela.roadmap.domain.LessonProgress;
import com.pela.roadmap.domain.RoadmapLesson;
import com.pela.roadmap.domain.RoadmapTopic;
import com.pela.roadmap.domain.TopicProgress;
import com.pela.shared.domain.CefrLevel;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Đọc topic, lesson (đã phát hành) và tiến độ của learner. Cả một cấp được đọc trong một lần truy vấn vì mỗi lần đi về
 * DB ở xa tốn khoảng 200 ms (API-86).
 */
public interface RoadmapReadPort {

    /**
     * Topic đã phát hành của một cấp kèm tiến độ của learner.
     *
     * @param topics          theo order_index
     * @param lessons         topicId → lesson theo order_index
     * @param topicProgress   topicId → tiến độ (không có dòng = chưa học)
     * @param lessonProgress  lessonId → tiến độ
     * @param attemptsInCycle topicId → số lượt Final Test thuộc chu kỳ hiện tại của topic_progress (không có = 0)
     */
    record LevelContent(CefrLevel level, List<RoadmapTopic> topics, Map<UUID, List<RoadmapLesson>> lessons,
            Map<UUID, TopicProgress> topicProgress, Map<UUID, LessonProgress> lessonProgress,
            Map<UUID, Integer> attemptsInCycle) {
    }

    /** Cấp chưa có Topic nào thì các danh sách rỗng. */
    LevelContent level(UUID userId, CefrLevel level);

    /** Cấp chứa Topic; rỗng khi Topic không có hoặc chưa phát hành. */
    Optional<LevelContent> levelOfTopic(UUID userId, UUID topicId);

    /** Cấp chứa Lesson; rỗng khi Lesson hoặc Topic của nó không có hoặc chưa phát hành. */
    Optional<LevelContent> levelOfLesson(UUID userId, UUID lessonId);

    List<RoadmapTopic> publishedTopics(CefrLevel level);
}
