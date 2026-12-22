package com.pela.gamification.application.usecase;

import com.pela.gamification.domain.WeeklyOvertakes;
import com.pela.notification.application.port.in.NotifyUseCase;
import com.pela.notification.domain.NotificationPayload;
import com.pela.notification.domain.NotificationType;
import com.pela.social.application.port.in.FriendVisibilityUseCase;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * SI-4: báo learner khi một người bạn vượt hạng trong bảng Bạn bè tuần này. Mỗi người tối đa một thông báo mỗi ngày (theo
 * múi giờ bảng xếp hạng); nhiều người vượt cùng lúc thì báo người nhiều sao nhất. Gọi sau khi bảng mới đã commit.
 */
@Component
class OvertakeNotifier {

    private static final Logger log = LoggerFactory.getLogger(OvertakeNotifier.class);

    private final FriendVisibilityUseCase friends;
    private final NotifyUseCase notifications;

    OvertakeNotifier(FriendVisibilityUseCase friends, NotifyUseCase notifications) {
        this.friends = friends;
        this.notifications = notifications;
    }

    void recomputed(WeeklyOvertakes board, LocalDate weekStart, LocalDate today) {
        if (board.before().isEmpty()) {
            return;
        }
        // Xét từ người nhiều sao nhất, nên người vượt đầu tiên tìm thấy là người đứng cao nhất
        List<UUID> climbers = board.climbers().stream()
                .sorted(Comparator.comparingInt(board::starsNow).reversed().thenComparing(Comparator.naturalOrder()))
                .toList();
        Map<UUID, UUID> overtakenBy = new HashMap<>();
        for (UUID climber : climbers) {
            for (UUID friend : board.overtakenBy(climber, friends.visibleFriendIds(climber))) {
                overtakenBy.putIfAbsent(friend, climber);
            }
        }
        overtakenBy.forEach((userId, by) -> {
            try {
                notifications.notify(userId, NotificationType.FRIEND_OVERTAKE,
                        Map.of(NotificationPayload.ACTOR_ID, by.toString(), "periodStart", weekStart.toString()),
                        "friend_overtake:" + today);
            } catch (RuntimeException ex) {
                log.warn("friend_overtake notification failed: {}", ex.getClass().getSimpleName());
            }
        });
    }
}
