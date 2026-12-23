package com.pela.notification.application.usecase;

import com.pela.notification.application.port.in.PurgeNotificationsUseCase;
import com.pela.notification.application.port.out.NotificationStorePort;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import java.time.Duration;
import org.springframework.stereotype.Service;

@Service
public class PurgeNotificationsService implements PurgeNotificationsUseCase {

    static final String RETENTION_DAYS = "notification.retention_days";

    private final NotificationStorePort store;
    private final SettingsPort settings;
    private final ClockPort clock;

    public PurgeNotificationsService(NotificationStorePort store, SettingsPort settings, ClockPort clock) {
        this.store = store;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public int purgeExpired() {
        return store.deleteCreatedBefore(clock.now().minus(Duration.ofDays(settings.requiredInt(RETENTION_DAYS))));
    }
}
