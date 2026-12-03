package com.pela.gamification.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** UC-13 GET /v1/badges; BR-22 PUT /v1/profile/featured-badges (tối đa 3 huy hiệu đã đạt). */
public interface BadgeUseCase {

    int MAX_FEATURED = 3;

    record BadgeView(UUID badgeId, String name, String description, String iconUrl, String category, int tier,
            int threshold, int progress, Instant earnedAt, boolean isDisplayed) {
    }

    List<BadgeView> badges(UUID userId);

    /** Thay toàn bộ danh sách hiển thị. 422 BADGE_NOT_EARNED / VALIDATION_FAILED. @return id đang hiển thị */
    List<UUID> setFeatured(UUID userId, List<UUID> badgeIds);
}
