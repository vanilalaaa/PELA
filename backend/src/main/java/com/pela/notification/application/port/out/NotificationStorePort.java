package com.pela.notification.application.port.out;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

public interface NotificationStorePort {

    /** @return false nếu đã có thông báo cùng dedupeKey cho người này */
    boolean insert(UUID notificationId, UUID userId, String type, Map<String, Object> payload, String dedupeKey,
            Instant createdAt);

    /** Những người xuất hiện trong thông báo của learner. */
    Set<UUID> actorIds(UUID userId);

    /** {@code hiddenActors}: bỏ thông báo đến từ những người này. */
    List<Stored> page(UUID userId, Collection<UUID> hiddenActors, int offset, int limit);

    int count(UUID userId, Collection<UUID> hiddenActors);

    void markRead(UUID userId, Collection<UUID> notificationIds, Instant at);

    void markAllRead(UUID userId, Instant at);

    /** @return số dòng đã xoá */
    int deleteCreatedBefore(Instant cutoff);

    record Stored(UUID notificationId, String type, Map<String, Object> payload, Instant readAt, Instant createdAt) {
    }
}
