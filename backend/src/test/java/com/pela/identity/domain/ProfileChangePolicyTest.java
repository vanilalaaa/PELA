package com.pela.identity.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import org.junit.jupiter.api.Test;

class ProfileChangePolicyTest {

    private final ProfileChangePolicy policy = new ProfileChangePolicy(10, 30);
    private final Instant changed = Instant.parse("2026-11-01T00:00:00Z");

    @Test
    void firstChangeIsAlwaysAllowed() {
        assertThat(policy.nameChangeableAt(null, changed)).isNull();
        assertThat(policy.usernameChangeableAt(null, changed)).isNull();
    }

    @Test
    void nameWaitsTenDaysAndUsernameThirty() {
        Instant nineDays = changed.plusSeconds(9 * 86400);
        assertThat(policy.nameChangeableAt(changed, nineDays)).isEqualTo(Instant.parse("2026-11-11T00:00:00Z"));
        assertThat(policy.nameChangeableAt(changed, Instant.parse("2026-11-11T00:00:00Z"))).isNull();
        assertThat(policy.usernameChangeableAt(changed, Instant.parse("2026-11-30T23:59:59Z")))
                .isEqualTo(Instant.parse("2026-12-01T00:00:00Z"));
        assertThat(policy.usernameChangeableAt(changed, Instant.parse("2026-12-01T00:00:00Z"))).isNull();
    }

    @Test
    void adminNameHasNoWaitingTime() {
        Instant nextDay = changed.plusSeconds(86400);
        assertThat(policy.forRole(Role.ADMIN).nameChangeableAt(changed, changed)).isNull();
        assertThat(policy.forRole(Role.ADMIN).usernameChangeableAt(changed, nextDay)).isNotNull();
        assertThat(policy.forRole(Role.LEARNER).nameChangeableAt(changed, nextDay)).isNotNull();
    }

    @Test
    void usernameRules() {
        assertThat(Username.normalize("  Van.Huynh_1 ")).isEqualTo("van.huynh_1");
        UsernameRules rules = UsernameRules.of("^[a-z0-9._]+$", 3, 50);
        assertThat(rules.maxLength()).isEqualTo(30); // không vượt cột varchar(30)
        assertThat(rules.accepts("van.huynh_1")).isTrue();
        assertThat(rules.accepts("ab")).isFalse();
        assertThat(rules.accepts("has space")).isFalse();
        assertThat(rules.accepts("a".repeat(31))).isFalse();
        for (var bad : java.util.List.<org.assertj.core.api.ThrowableAssert.ThrowingCallable>of(
                () -> UsernameRules.of("^[a-z0-9._+$", 3, 30), () -> UsernameRules.of("^[a-z]+$", 10, 5),
                () -> UsernameRules.of("^[a-z]+$", 0, 5))) {
            org.assertj.core.api.Assertions.assertThatThrownBy(bad).isInstanceOf(IllegalArgumentException.class);
        }
    }
}
