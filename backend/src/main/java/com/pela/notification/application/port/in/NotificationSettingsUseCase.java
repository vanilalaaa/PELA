package com.pela.notification.application.port.in;

import com.pela.notification.domain.NotificationPreferences;
import java.util.UUID;

/** UC-27: cài đặt thông báo. */
public interface NotificationSettingsUseCase {

    NotificationPreferences get(UUID userId);

    NotificationPreferences update(UUID userId, NotificationPreferences.Patch patch);
}
