package com.pela.roadmap.application.port.out;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface TopicProgressPort {

    record LockedTopic(UUID topicId, int starsSinceLock) {
    }

    /** Topic đang khoá của learner (khoá dòng để cập nhật); lessonId != null thì chỉ Topic chứa Lesson đó. */
    List<LockedTopic> lockLockedTopics(UUID userId, UUID lessonId);

    void updateCounter(UUID userId, UUID topicId, int starsSinceLock);

    /** Mở 1 lượt: chu kỳ mới, bộ đếm 0, trạng thái in_progress, unlocked_at. */
    void grantAttempt(UUID userId, UUID topicId, Instant at);
}
