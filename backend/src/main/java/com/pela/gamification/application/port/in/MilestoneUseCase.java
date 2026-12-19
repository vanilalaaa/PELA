package com.pela.gamification.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** UC-13: mốc chúc mừng chưa xem (huy hiệu, streak); client báo đã xem để không hiện lại. */
public interface MilestoneUseCase {

    record Milestone(UUID milestoneId, String kind, Map<String, Object> payload, Instant createdAt) {
    }

    List<Milestone> pending(UUID userId);

    /** Idempotent; id của người khác hoặc không tồn tại bị bỏ qua. */
    void markSeen(UUID userId, List<UUID> milestoneIds);
}
