package com.pela.social.application.port.in;

import java.util.Collection;
import java.util.Set;
import java.util.UUID;

/** BR-12, BR-31: bạn bè đã chấp nhận của learner, bỏ người chặn hoặc bị chặn theo cả hai chiều. */
public interface FriendVisibilityUseCase {

    Set<UUID> visibleFriendIds(UUID userId);

    /** Những người trong {@code otherIds} còn khả dụng và không có quan hệ chặn với learner (bạn bè hay không). */
    Set<UUID> visibleAmong(UUID userId, Collection<UUID> otherIds);
}
