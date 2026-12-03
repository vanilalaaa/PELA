package com.pela.social.application.port.in;

import java.util.Set;
import java.util.UUID;

/** BR-12, BR-31: bạn bè đã chấp nhận của learner, bỏ người chặn hoặc bị chặn theo cả hai chiều. */
public interface FriendVisibilityUseCase {

    Set<UUID> visibleFriendIds(UUID userId);
}
