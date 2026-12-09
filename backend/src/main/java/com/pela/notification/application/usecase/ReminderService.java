package com.pela.notification.application.usecase;

import com.pela.gamification.application.port.in.StreakStatusUseCase;
import com.pela.gamification.application.port.in.StreakStatusUseCase.StreakStatus;
import com.pela.identity.application.port.in.UserDirectoryUseCase;
import com.pela.identity.application.port.in.UserDirectoryUseCase.LearnerZone;
import com.pela.notification.application.port.in.SendRemindersUseCase;
import com.pela.notification.application.port.out.NotificationPreferencePort;
import com.pela.notification.domain.NotificationPreferences;
import com.pela.notification.domain.NotificationType;
import com.pela.notification.domain.ReminderPolicy;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class ReminderService implements SendRemindersUseCase {

    static final String STREAK_AT_RISK_TIME = "notification.streak_at_risk_local_time";
    static final int BATCH = 500;

    private final UserDirectoryUseCase directory;
    private final StreakStatusUseCase streaks;
    private final NotificationPreferencePort prefs;
    private final NotifyService notify;
    private final SettingsPort settings;
    private final ClockPort clock;

    public ReminderService(UserDirectoryUseCase directory, StreakStatusUseCase streaks,
            NotificationPreferencePort prefs, NotifyService notify, SettingsPort settings, ClockPort clock) {
        this.directory = directory;
        this.streaks = streaks;
        this.prefs = prefs;
        this.notify = notify;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public int sendDailyReminders() {
        return run(NotificationType.DAILY_REMINDER, (p, local, status) ->
                ReminderPolicy.dailyReminderDue(p, local.toLocalTime(), status.activeToday()));
    }

    @Override
    public int notifyStreakAtRisk() {
        LocalTime threshold = LocalTime.parse(settings.requiredString(STREAK_AT_RISK_TIME));
        return run(NotificationType.STREAK_AT_RISK, (p, local, status) -> ReminderPolicy.streakAtRiskDue(p,
                local.toLocalTime(), threshold, status.atRisk(local.toLocalDate())));
    }

    private int run(NotificationType type, Rule rule) {
        Instant now = clock.now();
        int sent = 0;
        UUID after = null;
        while (true) {
            List<LearnerZone> batch = directory.activeLearnerZones(after, BATCH);
            if (batch.isEmpty()) {
                return sent;
            }
            after = batch.get(batch.size() - 1).userId();
            Map<UUID, LocalDateTime> local = new HashMap<>();
            batch.forEach(z -> local.put(z.userId(), LocalDateTime.ofInstant(now, zone(z.timezone()))));
            Map<UUID, NotificationPreferences> stored = prefs.findAll(local.keySet());
            Map<UUID, LocalDate> today = new HashMap<>();
            local.forEach((id, t) -> {
                NotificationPreferences p = stored.getOrDefault(id, NotificationPreferences.defaults());
                if (p.allows(type)) {
                    today.put(id, t.toLocalDate());
                }
            });
            Map<UUID, StreakStatus> statuses = streaks.statuses(today);
            for (UUID id : today.keySet()) {
                NotificationPreferences p = stored.getOrDefault(id, NotificationPreferences.defaults());
                LocalDateTime t = local.get(id);
                if (rule.due(p, t, statuses.get(id)) && notify.deliver(id, type,
                        Map.of("localDate", t.toLocalDate().toString()),
                        ReminderPolicy.dedupeKey(type, t.toLocalDate()))) {
                    sent++;
                }
            }
            if (batch.size() < BATCH) {
                return sent;
            }
        }
    }

    private static ZoneId zone(String timezone) {
        try {
            return ZoneId.of(timezone);
        } catch (DateTimeException ex) {
            return ZoneId.of("Asia/Ho_Chi_Minh");
        }
    }

    @FunctionalInterface
    private interface Rule {
        boolean due(NotificationPreferences prefs, LocalDateTime local, StreakStatus status);
    }
}
