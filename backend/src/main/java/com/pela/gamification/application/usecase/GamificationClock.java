package com.pela.gamification.application.usecase;

import com.pela.identity.application.port.in.GetCurrentUserUseCase;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Múi giờ learner (users.timezone, BR-11) và múi giờ chung của bảng xếp hạng (leaderboard.timezone, BR-12). */
@Component
public class GamificationClock {

    static final ZoneId FALLBACK_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    static final String LEADERBOARD_ZONE_SETTING = "leaderboard.timezone";

    private final GetCurrentUserUseCase users;
    private final ClockPort clock;
    private final SettingsPort settings;

    public GamificationClock(GetCurrentUserUseCase users, ClockPort clock, SettingsPort settings) {
        this.users = users;
        this.clock = clock;
        this.settings = settings;
    }

    public Instant now() {
        return clock.now();
    }

    public ZoneId learnerZone(UUID userId) {
        try {
            return ZoneId.of(users.currentUser(userId).timezone());
        } catch (Exception e) {
            return FALLBACK_ZONE;
        }
    }

    public LocalDate learnerToday(UUID userId) {
        return today(learnerZone(userId));
    }

    /** Dùng khi đã có múi giờ, để không đọc lại bảng users. */
    public LocalDate today(ZoneId zone) {
        return LocalDate.ofInstant(clock.now(), zone);
    }

    public ZoneId leaderboardZone() {
        return ZoneId.of(settings.requiredString(LEADERBOARD_ZONE_SETTING));
    }
}
