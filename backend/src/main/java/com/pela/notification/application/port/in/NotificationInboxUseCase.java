package com.pela.notification.application.port.in;

import java.util.UUID;

/** Hộp thông báo trong app (UC-28). */
public interface NotificationInboxUseCase {

    int unreadCount(UUID userId);
}
