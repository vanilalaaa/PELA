package com.pela.notification.application.usecase;

import com.pela.notification.application.port.in.NotifyUseCase;
import com.pela.notification.application.port.out.DevicePort;
import com.pela.notification.application.port.out.NotificationPreferencePort;
import com.pela.notification.application.port.out.NotificationStorePort;
import com.pela.notification.application.port.out.PushPort;
import com.pela.notification.application.port.out.PushPort.PushMessage;
import com.pela.notification.domain.NotificationPreferences;
import com.pela.notification.domain.NotificationType;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.IdGeneratorPort;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class NotifyService implements NotifyUseCase {

    private static final Logger log = LoggerFactory.getLogger(NotifyService.class);

    private final NotificationPreferencePort prefs;
    private final NotificationStorePort store;
    private final DevicePort devices;
    private final PushPort push;
    private final ClockPort clock;
    private final IdGeneratorPort ids;

    public NotifyService(NotificationPreferencePort prefs, NotificationStorePort store, DevicePort devices,
            PushPort push, ClockPort clock, IdGeneratorPort ids) {
        this.prefs = prefs;
        this.store = store;
        this.devices = devices;
        this.push = push;
        this.clock = clock;
        this.ids = ids;
    }

    @Override
    public boolean notify(UUID userId, NotificationType type, Map<String, Object> payload, String dedupeKey) {
        NotificationPreferences p = prefs.find(userId).orElseGet(NotificationPreferences::defaults);
        return p.allows(type) && deliver(userId, type, payload, dedupeKey);
    }

    /** Đã kiểm cài đặt ở nơi gọi. */
    boolean deliver(UUID userId, NotificationType type, Map<String, Object> payload, String dedupeKey) {
        UUID id = ids.newId();
        if (!store.insert(id, userId, type.code(), payload, dedupeKey, clock.now())) {
            return false;
        }
        List<String> tokens = devices.pushTokens(userId);
        if (!tokens.isEmpty()) {
            try {
                push.send(new PushMessage(tokens, type.code(), Map.of("type", type.code(),
                        "notificationId", id.toString())));
            } catch (RuntimeException ex) {
                // Thông báo trong app đã lưu; push lỗi không làm hỏng thao tác gọi
                log.warn("Push failed for type {}: {}", type.code(), ex.getClass().getSimpleName());
            }
        }
        return true;
    }
}
