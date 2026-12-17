package com.pela.social.application.port.in;

import java.util.UUID;

/** Thẻ người dùng trong tìm kiếm, danh sách bạn, lời mời. Không có email, sao hay bài viết (UC-05). */
public record UserCard(UUID userId, String fullName, String username, String avatarUrl, String cefrLevel,
        String relation, UUID requestId) {
}
