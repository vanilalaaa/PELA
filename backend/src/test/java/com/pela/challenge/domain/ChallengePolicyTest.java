package com.pela.challenge.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ChallengePolicyTest {

    static final List<double[]> BANDS = List.of(new double[] {100, 5}, new double[] {80, 4}, new double[] {60, 3},
            new double[] {40, 2}, new double[] {20, 1});

    @Test
    void sundayIsWeekly() {
        assertThat(ChallengePolicy.typeOn(LocalDate.parse("2026-12-06"))).isEqualTo(ChallengeType.WEEKLY);
        assertThat(ChallengePolicy.typeOn(LocalDate.parse("2026-12-07"))).isEqualTo(ChallengeType.DAILY);
        assertThat(ChallengePolicy.nextWeeklyDate(LocalDate.parse("2026-12-03"))).isEqualTo(LocalDate.parse("2026-12-06"));
    }

    @Test
    void sizeByStudyTimeWithSmallestAsDefault() {
        var sizes = Map.of("5", 10, "10", 12, "20", 15, "30", 15);
        assertThat(ChallengePolicy.size(sizes, 20)).isEqualTo(15);
        assertThat(ChallengePolicy.size(sizes, null)).isEqualTo(10);
        assertThat(ChallengePolicy.size(sizes, 7)).isEqualTo(10);
    }

    @Test
    void weeklyGetsBonusStarOnlyOnPerfect() {
        assertThat(ChallengePolicy.stars(ChallengeType.WEEKLY, 30, 30, BANDS, true)).isEqualTo(6);
        assertThat(ChallengePolicy.stars(ChallengeType.WEEKLY, 30, 30, BANDS, false)).isEqualTo(5);
        assertThat(ChallengePolicy.stars(ChallengeType.WEEKLY, 29, 30, BANDS, true)).isEqualTo(4);
        assertThat(ChallengePolicy.stars(ChallengeType.DAILY, 10, 10, BANDS, true)).isEqualTo(5);
        assertThat(ChallengePolicy.stars(ChallengeType.DAILY, 0, 0, BANDS, true)).isZero();
    }

    private static java.util.List<java.util.UUID> words(int n) {
        return java.util.stream.Stream.generate(java.util.UUID::randomUUID).limit(n).toList();
    }

    /** BR-23: cỡ bài và từ lặp của phiên do app sinh. */
    @Test
    void offlineDailyMayBeShorterOnlyWhenTheServerLacksWords() {
        var sizes = java.util.Map.of("5", 10, "30", 15);
        assertThat(ChallengePolicy.isPossibleSelection(ChallengeType.DAILY, words(10), sizes, 10, 500)).isTrue();
        assertThat(ChallengePolicy.isPossibleSelection(ChallengeType.DAILY, words(15), sizes, 10, 500)).isTrue();
        assertThat(ChallengePolicy.isPossibleSelection(ChallengeType.DAILY, words(16), sizes, 10, 500)).isFalse();
        assertThat(ChallengePolicy.isPossibleSelection(ChallengeType.DAILY, words(6), sizes, 10, 500)).isFalse();
        assertThat(ChallengePolicy.isPossibleSelection(ChallengeType.DAILY, words(6), sizes, 10, 6)).isTrue();
        assertThat(ChallengePolicy.isPossibleSelection(ChallengeType.DAILY, words(5), sizes, 10, 6)).isFalse();
        assertThat(ChallengePolicy.isPossibleSelection(ChallengeType.DAILY, words(0), sizes, 10, 0)).isFalse();
    }

    @Test
    void offlineWeeklyRepeatsEachWordAtMostTwice() {
        var sizes = java.util.Map.of("5", 25, "30", 40);
        var ten = words(10);
        var twice = new java.util.ArrayList<>(ten);
        twice.addAll(ten);
        assertThat(ChallengePolicy.isPossibleSelection(ChallengeType.WEEKLY, twice, sizes, 10, 500)).isTrue();
        assertThat(ChallengePolicy.isPossibleSelection(ChallengeType.WEEKLY, twice.subList(0, 19), sizes, 10, 500))
                .isFalse();
        assertThat(ChallengePolicy.isPossibleSelection(ChallengeType.WEEKLY, twice, sizes, 11, 500)).isFalse();
        twice.addAll(ten);
        assertThat(ChallengePolicy.isPossibleSelection(ChallengeType.WEEKLY, twice, sizes, 10, 500)).isFalse();
        assertThat(ChallengePolicy.isPossibleSelection(ChallengeType.WEEKLY, words(25), sizes, 10, 500)).isTrue();
        assertThat(ChallengePolicy.isPossibleSelection(ChallengeType.WEEKLY, words(41), sizes, 10, 500)).isFalse();
    }
}
