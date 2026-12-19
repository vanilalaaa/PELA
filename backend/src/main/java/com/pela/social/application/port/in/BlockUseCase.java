package com.pela.social.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** UC-26, BR-31: chặn xoá quan hệ bạn bè và lời mời, ẩn hai chiều; người bị chặn không được báo. */
public interface BlockUseCase {

    /** Idempotent. 404 USER_NOT_FOUND, 422 CANNOT_BLOCK_SELF. */
    void block(UUID userId, UUID targetId);

    /** Idempotent; không khôi phục quan hệ bạn bè trước đó. */
    void unblock(UUID userId, UUID targetId);

    List<BlockedUser> blocked(UUID userId);

    record BlockedUser(UUID userId, String fullName, String username, String avatarUrl, Instant blockedAt) {
    }
}
