package com.pela.notification.application.port.out;

import java.util.UUID;

public interface NotificationReadPort {

    int unreadCount(UUID userId);
}
