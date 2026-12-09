package com.pela.notification.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Hộp thông báo trong app (UC-27). */
public interface NotificationInboxUseCase {

    int unreadCount(UUID userId);

    /** 422 khi page < 1 hoặc limit ngoài 1..100. */
    InboxPage list(UUID userId, int page, int limit);

    /** Đánh dấu một số thông báo, hoặc tất cả khi {@code all}. @return số chưa đọc còn lại */
    int markRead(UUID userId, List<UUID> notificationIds, boolean all);

    record Item(UUID notificationId, String type, Map<String, Object> payload, Instant readAt, Instant createdAt) {
    }

    record InboxPage(List<Item> items, int page, int limit, int total, int unreadCount) {
    }
}
