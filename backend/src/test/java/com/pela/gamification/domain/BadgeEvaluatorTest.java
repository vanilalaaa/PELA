package com.pela.gamification.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.pela.gamification.domain.BadgeEvaluator.BadgeRule;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class BadgeEvaluatorTest {

    @Test
    void awardsReachedTiersNotAlreadyEarned() {
        UUID t1 = UUID.randomUUID();
        UUID t2 = UUID.randomUUID();
        UUID t3 = UUID.randomUUID();
        List<BadgeRule> rules = List.of(new BadgeRule(t1, "current_streak", 3), new BadgeRule(t2, "current_streak", 7),
                new BadgeRule(t3, "friends_count", 1));
        assertThat(BadgeEvaluator.newlyEarned(rules, Map.of("current_streak", 7), Set.of(t1))).containsExactly(t2);
    }
}
