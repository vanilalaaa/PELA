package com.pela.roadmap.application.port.out;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface TopicProgressPort {

    record LockedTopic(UUID topicId, int starsSinceLock) {
    }

    /** Topic đang khoá của learner (khoá dòng để cập nhật); lessonId != null thì chỉ Topic chứa Lesson đó. */
    List<LockedTopic> lockLockedTopics(UUID userId, UUID lessonId);

    /** Chỉ cập nhật khi Topic vẫn đang khoá. */
    void updateCounter(UUID userId, UUID topicId, int starsSinceLock);

    /**
     * Mở 1 lượt (chu kỳ mới, bộ đếm 0, in_progress, unlocked_at; giữ locked_at) chỉ khi Topic vẫn khoá và bộ đếm + stars
     * ≥ ngưỡng, để hai phiên đồng thời cùng vượt ngưỡng chỉ mở 1 lượt. @return true nếu đã mở
     */
    boolean grantAttempt(UUID userId, UUID topicId, int stars, int threshold, Instant at);
}
