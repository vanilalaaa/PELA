package com.pela.notification.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Hộp thông báo trong app (UC-27); ẩn thông báo từ người có quan hệ chặn, bị khoá hoặc đã xoá (SAF-2, K18). */
public interface NotificationInboxUseCase {

    int unreadCount(UUID userId);

    /** 422 khi page < 1 hoặc limit ngoài 1..100. */
    InboxPage list(UUID userId, int page, int limit);

    /** Đánh dấu một số thông báo, hoặc tất cả khi {@code all}. @return số chưa đọc còn lại */
    int markRead(UUID userId, List<UUID> notificationIds, boolean all);

    /** {@code actor}: hồ sơ HIỆN TẠI của người gây ra thông báo (K18); null với loại không có người liên quan. */
    record Item(UUID notificationId, String type, Map<String, Object> payload, Actor actor, Instant readAt,
            Instant createdAt) {
    }

    record Actor(UUID userId, String fullName, String username, String avatarUrl) {
    }

    record InboxPage(List<Item> items, int page, int limit, int total, int unreadCount) {
    }
}
