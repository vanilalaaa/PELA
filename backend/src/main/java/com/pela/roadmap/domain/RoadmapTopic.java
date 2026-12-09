package com.pela.roadmap.domain;

import com.pela.shared.domain.CefrLevel;
import java.util.UUID;

/** Topic đã phát hành. */
public record RoadmapTopic(UUID topicId, CefrLevel level, String name, int orderIndex) {
}
