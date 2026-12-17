package com.pela.notification.application.port.out;

import com.pela.notification.domain.NotificationPreferences;
import java.time.Instant;
import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public interface NotificationPreferencePort {

    Optional<NotificationPreferences> find(UUID userId);

    /** Chỉ người đã có dòng cài đặt; người chưa có dùng mặc định. */
    Map<UUID, NotificationPreferences> findAll(Collection<UUID> userIds);

    void save(UUID userId, NotificationPreferences prefs, Instant at);
}
