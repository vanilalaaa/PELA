package com.pela.gamification.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pela.shared.domain.exception.ConflictException;
import java.time.LocalDate;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** BR-11, BR-27. */
class StreakPolicyTest {

    private static final LocalDate D1 = LocalDate.of(2026, 12, 10);

    private static StreakState streakOf(int days, LocalDate last) {
        StreakState s = StreakState.empty();
        for (int i = days - 1; i >= 0; i--) {
            s = StreakPolicy.recordActivity(s, last.minusDays(i));
        }
        return s;
    }

    @Test
    void incrementsOncePerLocalDayAndResetsAfterGap() {
        StreakState s = streakOf(3, D1);
        assertThat(s.current()).isEqualTo(3);
        assertThat(StreakPolicy.recordActivity(s, D1)).isEqualTo(s);
        assertThat(StreakPolicy.recordActivity(s, D1.plusDays(1)).current()).isEqualTo(4);
        StreakState afterGap = StreakPolicy.recordActivity(s, D1.plusDays(3));
        assertThat(afterGap.current()).isEqualTo(1);
        assertThat(afterGap.longest()).isEqualTo(3);
        assertThat(StreakPolicy.currentAt(s, D1.plusDays(1))).isEqualTo(3);
        assertThat(StreakPolicy.currentAt(s, D1.plusDays(2))).isZero();
    }

    @Test
    void restoreOneMissedDayBeforeStudyingTodayNeedsStudyToIncrease() {
        StreakState s = streakOf(5, D1);            // học tới D1, lỡ D1+1
        LocalDate today = D1.plusDays(2);
        assertThat(StreakPolicy.restorableDay(s, today)).isEqualTo(D1.plusDays(1));
        StreakState restored = StreakPolicy.restore(s, today, 3);
        assertThat(StreakPolicy.currentAt(restored, today)).isEqualTo(5);      // chưa tăng
        assertThat(restored.restoresUsed()).isEqualTo(1);
        assertThat(StreakPolicy.recordActivity(restored, today).current()).isEqualTo(6);
    }

    @Test
    void restoredDayOnlyBridgesStreakTenBecomesElevenNotTwelve() {
        StreakState s = streakOf(10, D1);                         // học tới Thứ Hai D1, lỡ D1+1
        LocalDate wed = D1.plusDays(2);
        StreakState restored = StreakPolicy.restore(s, wed, 3);
        assertThat(StreakPolicy.recordActivity(restored, wed).current()).isEqualTo(11);
    }

    @Test
    void restoredButNoStudyThatDayStillBreaksNextDay() {
        StreakState s = streakOf(10, D1);
        StreakState restored = StreakPolicy.restore(s, D1.plusDays(2), 3);  // khôi phục D1+1 nhưng không học D1+2
        StreakState next = StreakPolicy.recordActivity(restored, D1.plusDays(3));
        assertThat(next.current()).isEqualTo(1);
        assertThat(StreakPolicy.currentAt(restored, D1.plusDays(3))).isZero();
    }

    @Test
    void restoreAfterStudyingTodayRejoinsChain() {
        StreakState s = StreakPolicy.recordActivity(streakOf(5, D1), D1.plusDays(2));
        assertThat(s.current()).isEqualTo(1);
        StreakState restored = StreakPolicy.restore(s, D1.plusDays(2), 3);
        assertThat(restored.current()).isEqualTo(6);
        assertThat(restored.longest()).isEqualTo(6);
    }

    @Test
    void twoMissedDaysOrLateRestoreRejected() {
        StreakState s = streakOf(5, D1);
        assertThatThrownBy(() -> StreakPolicy.restore(s, D1.plusDays(3), 3))
                .isInstanceOf(ConflictException.class).extracting("code")
                .isEqualTo(StreakPolicy.RESTORE_NOT_AVAILABLE);
        // Học D1+2 nhưng không khôi phục trong ngày: sang D1+3 hết hạn
        StreakState studied = StreakPolicy.recordActivity(s, D1.plusDays(2));
        assertThatThrownBy(() -> StreakPolicy.restore(studied, D1.plusDays(3), 3))
                .extracting("code").isEqualTo(StreakPolicy.RESTORE_NOT_AVAILABLE);
        // Không lỡ ngày nào
        assertThatThrownBy(() -> StreakPolicy.restore(s, D1.plusDays(1), 3))
                .extracting("code").isEqualTo(StreakPolicy.RESTORE_NOT_AVAILABLE);
    }

    @Test
    void fourthRestoreInMonthRejectedAndCounterResetsOnFirst() {
        LocalDate day = LocalDate.of(2026, 12, 2);
        StreakState s = streakOf(2, day);
        for (int i = 0; i < 3; i++) {
            day = day.plusDays(2);                               // lỡ 1 ngày
            s = StreakPolicy.restore(s, day, 3);
            s = StreakPolicy.recordActivity(s, day);
        }
        assertThat(s.restoresUsed()).isEqualTo(3);
        StreakState fourth = s;
        LocalDate next = day.plusDays(2);
        assertThatThrownBy(() -> StreakPolicy.restore(fourth, next, 3))
                .isInstanceOf(ConflictException.class).extracting("code")
                .isEqualTo(StreakPolicy.RESTORE_LIMIT_REACHED);

        // Sang tháng mới (giờ local): đếm lại từ 0
        StreakState dec = streakOf(4, LocalDate.of(2026, 12, 30));
        StreakState decUsed = new StreakState(dec.current(), dec.longest(), dec.lastActiveDate(), 3,
                LocalDate.of(2026, 12, 1), null, null);
        StreakState jan = StreakPolicy.restore(decUsed, LocalDate.of(2027, 1, 1), 3);
        assertThat(jan.restoresUsed()).isEqualTo(1);
        assertThat(jan.restoresMonth()).isEqualTo(LocalDate.of(2027, 1, 1));
    }

    @Test
    void lateDayJoinsTheRunThatEndsAtTheLastActiveDay() {
        StreakState s = streakOf(1, D1); // đã ghi D1, giờ mới nhận D1-1 rồi D1-2
        s = StreakPolicy.recordLateActivity(s, Map.of(D1, "active", D1.minusDays(1), "active"));
        assertThat(s.current()).isEqualTo(2);
        s = StreakPolicy.recordLateActivity(s,
                Map.of(D1, "active", D1.minusDays(1), "active", D1.minusDays(2), "active"));
        assertThat(s.current()).isEqualTo(3);
        assertThat(s.longest()).isEqualTo(3);
        assertThat(s.lastActiveDate()).isEqualTo(D1);
    }

    @Test
    void lateDayNeverLowersTheStreakAndRestoredDaysOnlyLink() {
        StreakState s = streakOf(5, D1);
        assertThat(StreakPolicy.recordLateActivity(s, Map.of(D1, "active", D1.minusDays(9), "active"))).isEqualTo(s);
        assertThat(StreakPolicy.recordLateActivity(streakOf(1, D1),
                Map.of(D1, "active", D1.minusDays(1), "restored", D1.minusDays(2), "active")).current()).isEqualTo(2);
    }

    @Test
    void lateDayThatFillsTheGapClearsTheBrokenStreak() {
        StreakState s = StreakPolicy.recordActivity(streakOf(2, D1), D1.plusDays(2)); // lỡ D1+1
        assertThat(s.brokenOn()).isEqualTo(D1.plusDays(1));
        StreakState filled = StreakPolicy.recordLateActivity(s, Map.of(D1.minusDays(1), "active", D1, "active",
                D1.plusDays(1), "active", D1.plusDays(2), "active"));
        assertThat(filled.current()).isEqualTo(4);
        assertThat(filled.brokenOn()).isNull();
        assertThat(filled.brokenStreak()).isNull();
    }
}
