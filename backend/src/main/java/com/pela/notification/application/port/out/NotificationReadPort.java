package com.pela.notification.application.port.out;

import java.util.Collection;
import java.util.UUID;

public interface NotificationReadPort {

    /** {@code hiddenActors}: bỏ thông báo đến từ những người này. */
    int unreadCount(UUID userId, Collection<UUID> hiddenActors);
}
