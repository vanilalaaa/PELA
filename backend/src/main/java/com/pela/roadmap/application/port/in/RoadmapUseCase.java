package com.pela.roadmap.application.port.in;

import com.pela.roadmap.domain.RoadmapPolicy.TopicView;
import com.pela.shared.domain.CefrLevel;
import java.util.List;
import java.util.UUID;

/** UC-06: lộ trình Topic/Lesson và trạng thái Final Test của learner. */
public interface RoadmapUseCase {

    /** @param level null = cấp hiện tại */
    Roadmap roadmap(UUID userId, CefrLevel level);

    TopicView topic(UUID userId, UUID topicId);

    record Roadmap(CefrLevel level, CefrLevel currentLevel, List<TopicView> topics) {
    }
}
