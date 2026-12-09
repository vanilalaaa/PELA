package com.pela.gamification.application.port.out;

import java.time.LocalDate;
import java.util.Collection;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

public interface StreakStatusPort {

    /** user_id → (current_streak, last_active_date). Không có dòng streak thì không có trong map. */
    Map<UUID, Row> streaks(Collection<UUID> userIds);

    /** Cặp (user, ngày) đã có streak_day. */
    Set<UUID> activeOn(Map<UUID, LocalDate> localToday);

    record Row(int currentStreak, LocalDate lastActiveDate) {
    }
}
