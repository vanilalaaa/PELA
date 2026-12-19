package com.pela.gamification.domain;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;

/** BR-12: tuần xếp hạng thứ Hai 00:00 – Chủ nhật 23:59 theo một múi giờ chung cho mọi learner. */
public record LeaderboardWeek(LocalDate start, Instant from, Instant to) {

    public static LeaderboardWeek containing(Instant at, ZoneId zone) {
        LocalDate monday = LocalDate.ofInstant(at, zone).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        return new LeaderboardWeek(monday, monday.atStartOfDay(zone).toInstant(),
                monday.plusWeeks(1).atStartOfDay(zone).toInstant());
    }
}
