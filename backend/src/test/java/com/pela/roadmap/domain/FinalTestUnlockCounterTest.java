package com.pela.roadmap.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** BR-20, AS-5. */
class FinalTestUnlockCounterTest {

    @Test
    void reachingThresholdGrantsOneAttemptAndResetsToZero() {
        assertThat(FinalTestUnlockCounter.add(25, 6, 30)).isEqualTo(new FinalTestUnlockCounter.Outcome(0, true));
        assertThat(FinalTestUnlockCounter.add(25, 4, 30)).isEqualTo(new FinalTestUnlockCounter.Outcome(29, false));
        assertThat(FinalTestUnlockCounter.add(29, 1, 30)).isEqualTo(new FinalTestUnlockCounter.Outcome(0, true));
    }
}
