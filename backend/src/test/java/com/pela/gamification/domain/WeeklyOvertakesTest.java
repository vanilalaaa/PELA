package com.pela.gamification.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class WeeklyOvertakesTest {

    private final UUID a = UUID.randomUUID();
    private final UUID b = UUID.randomUUID();

    private boolean overtakes(Map<UUID, Integer> before, Map<UUID, Integer> after) {
        return new WeeklyOvertakes(before, after).overtakenBy(b, List.of(a)).contains(a);
    }

    @Test
    void passingAFriendOrLeavingATieCounts() {
        assertThat(overtakes(Map.of(a, 10, b, 8), Map.of(a, 10, b, 11))).isTrue();
        assertThat(overtakes(Map.of(a, 10, b, 10), Map.of(a, 10, b, 11))).isTrue();
        assertThat(overtakes(Map.of(a, 10), Map.of(a, 10, b, 11))).isTrue();
    }

    @Test
    void reachingATieStayingAheadOrBothMovingDoesNotCount() {
        assertThat(overtakes(Map.of(a, 10, b, 8), Map.of(a, 10, b, 10))).isFalse();
        assertThat(overtakes(Map.of(a, 10, b, 12), Map.of(a, 10, b, 15))).isFalse();
        assertThat(overtakes(Map.of(a, 10, b, 8), Map.of(a, 13, b, 12))).isFalse();
    }

    @Test
    void someoneWithoutStarsThisWeekHasNoRankToLose() {
        assertThat(overtakes(Map.of(b, 0), Map.of(b, 5))).isFalse();
    }

    @Test
    void someoneRemovedFromTheBoardWasNotOvertaken() {
        assertThat(overtakes(Map.of(a, 10, b, 8), Map.of(b, 9))).isFalse();
        assertThat(overtakes(Map.of(a, 10, b, 8), Map.of(b, 11))).isFalse();
    }

    @Test
    void climbersAreThoseWithMoreStars() {
        assertThat(new WeeklyOvertakes(Map.of(a, 10, b, 8), Map.of(a, 10, b, 9)).climbers()).containsExactly(b);
    }
}
