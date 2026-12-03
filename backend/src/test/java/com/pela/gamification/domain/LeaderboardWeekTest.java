package com.pela.gamification.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** BR-12: tuần Thứ Hai 00:00 – Chủ nhật 23:59 giờ Asia/Ho_Chi_Minh cho mọi learner. */
class LeaderboardWeekTest {

    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

    @Test
    void sundayLastMinuteAndMondayMidnightVietnamTime() {
        Instant sunday2359 = Instant.parse("2026-12-06T16:59:00Z");   // CN 06/12 23:59 VN
        Instant monday0000 = Instant.parse("2026-12-06T17:00:00Z");   // T2 07/12 00:00 VN
        assertThat(LeaderboardWeek.containing(sunday2359, VN).start()).isEqualTo(LocalDate.of(2026, 11, 30));
        LeaderboardWeek next = LeaderboardWeek.containing(monday0000, VN);
        assertThat(next.start()).isEqualTo(LocalDate.of(2026, 12, 7));
        assertThat(next.from()).isEqualTo(monday0000);
        assertThat(next.to()).isEqualTo(Instant.parse("2026-12-13T17:00:00Z"));
    }

    @Test
    void learnerInAnotherTimeZoneUsesTheSameWeek() {
        // Learner ở New York: 12:30 Chủ nhật 06/12 local = 00:30 Thứ Hai 07/12 VN → đã sang tuần mới
        Instant at = Instant.parse("2026-12-06T17:30:00Z");
        assertThat(LocalDate.ofInstant(at, ZoneId.of("America/New_York"))).isEqualTo(LocalDate.of(2026, 12, 6));
        assertThat(LeaderboardWeek.containing(at, VN).start()).isEqualTo(LocalDate.of(2026, 12, 7));
    }

    @Test
    void friendsRankingSharesRankOnTies() {
        UUID a = UUID.fromString("00000000-0000-0000-0000-00000000000a");
        UUID b = UUID.fromString("00000000-0000-0000-0000-00000000000b");
        UUID c = UUID.fromString("00000000-0000-0000-0000-00000000000c");
        List<RankedEntry> r = RankedEntry.rank(List.of(new RankedEntry(c, 3, 0), new RankedEntry(a, 9, 0),
                new RankedEntry(b, 9, 0)));
        assertThat(r).extracting(RankedEntry::rank).containsExactly(1, 1, 3);
        assertThat(r).extracting(RankedEntry::userId).containsExactly(a, b, c);
    }
}
