package com.pela.shared.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pela.shared.application.port.out.AiCallException;
import com.pela.shared.application.port.out.AiCallException.Kind;
import com.pela.shared.application.port.out.SettingsPort;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class AiRetryTest {

    private static final Instant NOW = Instant.parse("2026-12-21T10:00:00Z");

    private final SettingsPort settings = key -> Optional.ofNullable(Map.of(
            "ai.rate_limit.max_retries", "2",
            "ai.rate_limit.backoff_ms", "1000",
            "ai.rate_limit.max_retry_after_ms", "30000",
            "ai.rate_limit.request_max_wait_ms", "5000",
            "ai.quota_reset_timezone", "\"America/Los_Angeles\"").get(key));
    private final List<Duration> sleeps = new ArrayList<>();
    private Instant now = NOW;
    private final AiRetry retry = new AiRetry(settings, d -> {
        sleeps.add(d);
        now = now.plus(d);
    }, () -> now, () -> 0.5);

    private static AiCallException rateLimited() {
        return new AiCallException(Kind.RATE_LIMITED, "429");
    }

    @Test
    void backsOffExponentiallyWithJitterThenSucceeds() {
        AtomicInteger calls = new AtomicInteger();

        String result = retry.call(() -> {
            if (calls.incrementAndGet() < 3) {
                throw rateLimited();
            }
            return "ok";
        }, AiRetry.Options.rateLimit());

        assertThat(result).isEqualTo("ok");
        // 1000 × 2^n + jitter 0.5 × 1000
        assertThat(sleeps).containsExactly(Duration.ofMillis(1500), Duration.ofMillis(2500));
    }

    @Test
    void givesUpAfterMaxRetries() {
        AtomicInteger calls = new AtomicInteger();

        assertThatThrownBy(() -> retry.call(() -> {
            calls.incrementAndGet();
            throw rateLimited();
        }, AiRetry.Options.rateLimit())).isInstanceOf(AiCallException.class);

        assertThat(calls).hasValue(3);
    }

    @Test
    void followsRetryInfoCappedAtThirtySeconds() {
        AtomicInteger calls = new AtomicInteger();

        retry.call(() -> {
            if (calls.incrementAndGet() == 1) {
                throw new AiCallException(Kind.RATE_LIMITED, "429", null, Duration.ofSeconds(90), false);
            }
            return "ok";
        }, AiRetry.Options.rateLimit());

        assertThat(sleeps).containsExactly(Duration.ofSeconds(30));
    }

    @Test
    void neverRetriesDailyQuotaSafetyOrInvalidJson() {
        for (AiCallException e : List.of(new AiCallException(Kind.RATE_LIMITED, "429", null, null, true),
                new AiCallException(Kind.SAFETY_BLOCKED, "blocked"), new AiCallException(Kind.INVALID_JSON, "bad"))) {
            AtomicInteger calls = new AtomicInteger();
            assertThatThrownBy(() -> retry.call(() -> {
                calls.incrementAndGet();
                throw e;
            }, AiRetry.Options.upTo(5, EnumSet.allOf(Kind.class)))).isSameAs(e);
            assertThat(calls).as(e.kind().name()).hasValue(1);
        }
        assertThat(sleeps).isEmpty();
    }

    @Test
    void doesNotWaitPastTheDeadline() {
        AtomicInteger calls = new AtomicInteger();

        assertThatThrownBy(() -> retry.call(() -> {
            calls.incrementAndGet();
            throw rateLimited();
        }, AiRetry.Options.rateLimitBefore(NOW.plusMillis(1200)))).isInstanceOf(AiCallException.class);

        assertThat(calls).hasValue(1);
        assertThat(sleeps).isEmpty();
    }

    @Test
    void timeoutIsNotRetriedForRateLimitOnlyOptions() {
        AtomicInteger calls = new AtomicInteger();

        assertThatThrownBy(() -> retry.call(() -> {
            calls.incrementAndGet();
            throw new AiCallException(Kind.TIMEOUT, "slow");
        }, AiRetry.Options.rateLimit())).isInstanceOf(AiCallException.class);

        assertThat(calls).hasValue(1);
    }

    @Test
    void duringRequestRetriesOnceAndOnlyWithinTheShortDeadline() {
        AtomicInteger calls = new AtomicInteger();
        assertThatThrownBy(() -> retry.call(() -> {
            calls.incrementAndGet();
            throw new AiCallException(Kind.RATE_LIMITED, "429", null, Duration.ofSeconds(30), false);
        }, retry.duringRequest(EnumSet.of(Kind.RATE_LIMITED)))).isInstanceOf(AiCallException.class);
        assertThat(calls).hasValue(1);
        assertThat(sleeps).isEmpty();

        calls.set(0);
        assertThatThrownBy(() -> retry.call(() -> {
            calls.incrementAndGet();
            throw rateLimited();
        }, retry.duringRequest(EnumSet.of(Kind.RATE_LIMITED)))).isInstanceOf(AiCallException.class);
        assertThat(calls).hasValue(2);
        assertThat(sleeps).containsExactly(Duration.ofMillis(1500));
    }

    @Test
    void dailyQuotaRetriesAfterTheProviderResetsItsDay() {
        // 10:00Z = 02:00 ở Los Angeles (PST, UTC-8) → mốc reset 00:00 ngày 22 giờ LA = 08:00Z, cộng 5 phút
        assertThat(retry.nextQuotaReset()).isEqualTo(Instant.parse("2026-12-22T08:05:00Z"));
        assertThat(retry.retryAt(new AiCallException(Kind.RATE_LIMITED, "429", null, null, true), Duration.ofMinutes(5)))
                .isEqualTo(Instant.parse("2026-12-22T08:05:00Z"));
        assertThat(retry.retryAt(new AiCallException(Kind.RATE_LIMITED, "429", null, Duration.ofMinutes(9), false),
                Duration.ofMinutes(5))).isEqualTo(NOW.plus(Duration.ofMinutes(9)));
    }
}
