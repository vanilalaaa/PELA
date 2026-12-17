package com.pela.notification.application.usecase;

import com.pela.identity.application.port.in.UserDirectoryUseCase;
import com.pela.notification.application.port.in.NotifyUseCase;
import com.pela.notification.application.port.out.DevicePort;
import com.pela.notification.application.port.out.NotificationPreferencePort;
import com.pela.notification.application.port.out.NotificationStorePort;
import com.pela.notification.application.port.out.PushPort;
import com.pela.notification.application.port.out.PushPort.PushMessage;
import com.pela.notification.application.port.out.ReminderLogPort;
import com.pela.notification.domain.NotificationPayload;
import com.pela.notification.domain.NotificationPreferences;
import com.pela.notification.domain.NotificationType;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.IdGeneratorPort;
import java.time.LocalDate;
import java.util.HashMap;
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
    private final ReminderLogPort reminders;
    private final UserDirectoryUseCase directory;

    public NotifyService(NotificationPreferencePort prefs, NotificationStorePort store, DevicePort devices,
            PushPort push, ClockPort clock, IdGeneratorPort ids, ReminderLogPort reminders,
            UserDirectoryUseCase directory) {
        this.prefs = prefs;
        this.store = store;
        this.devices = devices;
        this.push = push;
        this.clock = clock;
        this.ids = ids;
        this.reminders = reminders;
        this.directory = directory;
    }

    @Override
    public boolean notify(UUID userId, NotificationType type, Map<String, Object> payload, String dedupeKey) {
        if (type.pushOnly()) {
            throw new IllegalArgumentException(type + " is push-only");
        }
        UUID id = ids.newId();
        if (!store.insert(id, userId, type.code(), payload, dedupeKey, clock.now())) {
            return false;
        }
        if (prefs.find(userId).orElseGet(NotificationPreferences::defaults).allowsPush(type)) {
            List<String> tokens = devices.pushTokens(userId);
            if (!tokens.isEmpty()) {
                Map<String, String> data = new HashMap<>();
                data.put("notificationId", id.toString());
                if (payload != null && payload.get(NotificationPayload.ACTOR_ID) instanceof String actor) {
                    directory.availableName(UUID.fromString(actor)).ifPresent(name -> data.put("actorName", name));
                }
                send(tokens, type, data);
            }
        }
        return true;
    }

    /**
     * Nhắc chỉ có push, tối đa một lần mỗi loại mỗi ngày local; nơi gọi đã kiểm cài đặt. Chưa có thiết bị thì không
     * giữ lượt, để thiết bị đăng ký sau trong ngày vẫn nhận được.
     *
     * @return true nếu đã gửi
     */
    boolean remind(UUID userId, NotificationType type, LocalDate localDate) {
        List<String> tokens = devices.pushTokens(userId);
        if (tokens.isEmpty() || !reminders.claim(userId, type.code(), localDate)) {
            return false;
        }
        return send(tokens, type, Map.of("localDate", localDate.toString()));
    }

    private boolean send(List<String> tokens, NotificationType type, Map<String, String> data) {
        Map<String, String> all = new HashMap<>(data);
        all.put("type", type.code());
        try {
            push.send(new PushMessage(tokens, type.code(), Map.copyOf(all)));
            return true;
        } catch (RuntimeException ex) {
            log.warn("Push failed for type {}: {}", type.code(), ex.getClass().getSimpleName());
            return false;
        }
    }
}
