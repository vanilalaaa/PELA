package com.pela.notification.application.usecase;

import com.pela.notification.application.port.in.NotificationSettingsUseCase;
import com.pela.notification.application.port.out.NotificationPreferencePort;
import com.pela.notification.domain.NotificationPreferences;
import com.pela.shared.application.port.out.ClockPort;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class NotificationSettingsService implements NotificationSettingsUseCase {

    private final NotificationPreferencePort prefs;
    private final ClockPort clock;

    public NotificationSettingsService(NotificationPreferencePort prefs, ClockPort clock) {
        this.prefs = prefs;
        this.clock = clock;
    }

    @Override
    public NotificationPreferences get(UUID userId) {
        return prefs.find(userId).orElseGet(NotificationPreferences::defaults);
    }

    @Override
    public NotificationPreferences update(UUID userId, NotificationPreferences.Patch patch) {
        NotificationPreferences next = get(userId).patched(patch);
        prefs.save(userId, next, clock.now());
        return next;
    }
}
