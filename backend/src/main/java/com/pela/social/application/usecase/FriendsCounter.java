package com.pela.social.application.usecase;

import com.pela.gamification.application.port.in.RecordAchievementUseCase;
import com.pela.social.application.port.out.FriendshipPort;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/** UC-13: báo số bạn mới cho huy hiệu Kết bạn. Gọi sau khi thay đổi quan hệ đã commit. */
@Component
class FriendsCounter {

    private static final Logger log = LoggerFactory.getLogger(FriendsCounter.class);

    private final FriendshipPort friendships;
    private final RecordAchievementUseCase achievements;

    FriendsCounter(FriendshipPort friendships, RecordAchievementUseCase achievements) {
        this.friendships = friendships;
        this.achievements = achievements;
    }

    void changed(UUID a, UUID b) {
        update(a);
        update(b);
    }

    private void update(UUID userId) {
        try {
            achievements.friendsCountChanged(userId, () -> friendships.countAccepted(userId));
        } catch (RuntimeException ex) {
            // Quan hệ đã lưu; số bạn là giá trị tuyệt đối nên lần thay đổi sau tự ghi đúng
            log.warn("friends count update failed: {}", ex.getClass().getSimpleName());
        }
    }
}
