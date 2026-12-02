package com.pela.notification.application.usecase;

import com.pela.notification.application.port.in.NotificationInboxUseCase;
import com.pela.notification.application.port.out.NotificationReadPort;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class NotificationInboxService implements NotificationInboxUseCase {

    private final NotificationReadPort notifications;

    public NotificationInboxService(NotificationReadPort notifications) {
        this.notifications = notifications;
    }

    @Override
    public int unreadCount(UUID userId) {
        return notifications.unreadCount(userId);
    }
}
