package com.pela.notification.application.port.out;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public interface NotificationStorePort {

    /** @return false nếu đã có thông báo cùng dedupeKey cho người này */
    boolean insert(UUID notificationId, UUID userId, String type, Map<String, Object> payload, String dedupeKey,
            Instant createdAt);

    List<Stored> page(UUID userId, int offset, int limit);

    int count(UUID userId);

    void markRead(UUID userId, Collection<UUID> notificationIds, Instant at);

    void markAllRead(UUID userId, Instant at);

    record Stored(UUID notificationId, String type, Map<String, Object> payload, Instant readAt, Instant createdAt) {
    }
}
