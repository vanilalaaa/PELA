package com.pela.roadmap.domain;

import java.time.Instant;
import java.util.UUID;

/** Dòng topic_progress của learner (chưa có dòng = chưa học Topic). */
public record TopicProgress(UUID topicId, String status, int unlockCycle, int starsSinceLock, Instant lockedAt,
        Instant completedAt) {
}
