package com.pela.gamification.application.port.in;

import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

/** Trạng thái học hôm nay và streak của nhiều learner cùng lúc (job nhắc học, CI-2). */
public interface StreakStatusUseCase {

    /** @param localToday ngày local của từng learner */
    Map<UUID, StreakStatus> statuses(Map<UUID, LocalDate> localToday);

    record StreakStatus(boolean activeToday, int currentStreak, LocalDate lastActiveDate) {

        /** Có streak, chưa học hôm nay và học gần nhất là hôm qua: hết ngày sẽ mất streak. */
        public boolean atRisk(LocalDate today) {
            return !activeToday && currentStreak > 0 && today.minusDays(1).equals(lastActiveDate);
        }
    }
}
