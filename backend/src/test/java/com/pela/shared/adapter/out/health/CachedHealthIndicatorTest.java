package com.pela.shared.adapter.out.health;

import static org.assertj.core.api.Assertions.assertThat;

import com.pela.support.MutableClock;
import java.time.Instant;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.boot.actuate.health.Health;
import org.springframework.boot.actuate.health.Status;

class CachedHealthIndicatorTest {

    @Test
    void callersGetTheOldResultWhileASlowCheckIsRunning() throws Exception {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-25T01:00:00Z"));
        CountDownLatch started = new CountDownLatch(1);
        CountDownLatch finish = new CountDownLatch(1);
        CachedHealthIndicator indicator = new CachedHealthIndicator(clock) {
            private boolean first = true;

            @Override
            protected Health check() {
                if (first) {
                    first = false;
                    return Health.up().build();
                }
                started.countDown();
                try {
                    finish.await(10, TimeUnit.SECONDS);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
                return Health.down().build();
            }
        };
        assertThat(indicator.health().getStatus()).isEqualTo(Status.UP);
        clock.advance(CachedHealthIndicator.TTL);

        CompletableFuture<Health> slow = CompletableFuture.supplyAsync(indicator::health);
        assertThat(started.await(10, TimeUnit.SECONDS)).isTrue();
        Health meanwhile = CompletableFuture.supplyAsync(indicator::health).get(2, TimeUnit.SECONDS);
        finish.countDown();

        assertThat(meanwhile.getStatus()).isEqualTo(Status.UP);
        assertThat(slow.get(5, TimeUnit.SECONDS).getStatus()).isEqualTo(Status.DOWN);
        assertThat(indicator.health().getStatus()).isEqualTo(Status.DOWN);
    }
}
