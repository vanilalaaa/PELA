package com.pela.roadmap.application.port.out;

import com.pela.roadmap.domain.LessonProgress;
import com.pela.roadmap.domain.RoadmapLesson;
import com.pela.roadmap.domain.RoadmapTopic;
import com.pela.roadmap.domain.TopicProgress;
import com.pela.shared.domain.CefrLevel;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Đọc topic, lesson (đã phát hành) và tiến độ của learner. */
public interface RoadmapReadPort {

    List<RoadmapTopic> publishedTopics(CefrLevel level);

    Optional<RoadmapTopic> publishedTopic(UUID topicId);

    /** topicId → lesson theo order_index. */
    Map<UUID, List<RoadmapLesson>> publishedLessons(Collection<UUID> topicIds);

    Optional<RoadmapLesson> publishedLesson(UUID lessonId);

    Map<UUID, TopicProgress> topicProgress(UUID userId, Collection<UUID> topicIds);

    Map<UUID, LessonProgress> lessonProgress(UUID userId, Collection<UUID> lessonIds);

    /** topicId → số lượt Final Test thuộc chu kỳ hiện tại của topic_progress (0 nếu chưa có). */
    Map<UUID, Integer> finalTestAttemptsInCycle(UUID userId, Collection<UUID> topicIds);
}
