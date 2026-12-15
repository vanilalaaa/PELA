package com.pela.gamification.application.usecase;

import com.pela.notification.application.port.in.NotifyUseCase;
import com.pela.notification.domain.NotificationType;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/** Báo huy hiệu mới vào hộp thư, push theo công tắc tổng (K17, ADR 0009). Gọi sau khi transaction trao huy hiệu xong. */
@Component
class BadgeNotifier {

    private static final Logger log = LoggerFactory.getLogger(BadgeNotifier.class);

    private final NotifyUseCase notifications;

    BadgeNotifier(NotifyUseCase notifications) {
        this.notifications = notifications;
    }

    void earned(UUID userId, List<UUID> badgeIds) {
        for (UUID badgeId : badgeIds) {
            try {
                notifications.notify(userId, NotificationType.BADGE_EARNED, Map.of("badgeId", badgeId.toString()),
                        "badge_earned:" + badgeId);
            } catch (RuntimeException ex) {
                // Huy hiệu đã trao; thông báo lỗi không làm hỏng kết quả phiên học
                log.warn("badge_earned notification failed: {}", ex.getClass().getSimpleName());
            }
        }
    }
}
