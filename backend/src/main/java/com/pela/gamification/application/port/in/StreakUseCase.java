package com.pela.gamification.application.port.in;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.UUID;

/** UC-13: GET /v1/streak, POST /v1/streak/restore (BR-27), GET /v1/streak/history. */
public interface StreakUseCase {

    record RestoreInfo(boolean available, LocalDate missedDate, int restoresUsed, int restoresPerMonth) {
    }

    record StreakView(int currentStreak, int longestStreak, LocalDate lastActiveDate, boolean activeToday,
            RestoreInfo restore) {
    }

    record StreakDay(LocalDate date, String kind) {
    }

    record StreakHistory(YearMonth month, List<StreakDay> days) {
    }

    StreakView streak(UUID userId);

    StreakView restore(UUID userId);

    /** @param month null = tháng hiện tại theo giờ local của learner */
    StreakHistory history(UUID userId, YearMonth month);
}
