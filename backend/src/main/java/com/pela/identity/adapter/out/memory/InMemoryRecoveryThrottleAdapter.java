package com.pela.identity.adapter.out.memory;

import com.pela.identity.application.port.out.RecoveryThrottlePort;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

/** Trong bộ nhớ như phiên khôi phục (ADR 0006, 0016): đúng khi chạy một instance, về 0 khi khởi động lại. */
@Component
public class InMemoryRecoveryThrottleAdapter implements RecoveryThrottlePort {

    private static final Duration WINDOW = Duration.ofHours(1);

    private final Map<String, Deque<Instant>> requests = new HashMap<>();

    @Override
    public synchronized Duration tryAcquire(String email, Duration minInterval, int maxPerHour, Instant now) {
        Deque<Instant> recent = requests.computeIfAbsent(email, k -> new ArrayDeque<>());
        dropOld(recent, now);
        Duration wait = Duration.ZERO;
        if (!recent.isEmpty()) {
            wait = Duration.between(now, recent.peekLast().plus(minInterval));
            if (recent.size() >= maxPerHour) {
                Duration untilSlot = Duration.between(now, recent.peekFirst().plus(WINDOW));
                wait = untilSlot.compareTo(wait) > 0 ? untilSlot : wait;
            }
        }
        if (wait.isPositive()) {
            return wait;
        }
        recent.addLast(now);
        return Duration.ZERO;
    }

    @Override
    public synchronized void release(String email, Instant acquiredAt) {
        Deque<Instant> recent = requests.get(email);
        if (recent != null) {
            recent.removeLastOccurrence(acquiredAt);
        }
    }

    @Override
    public synchronized void removeExpired(Instant now) {
        requests.values().removeIf(recent -> {
            dropOld(recent, now);
            return recent.isEmpty();
        });
    }

    private static void dropOld(Deque<Instant> recent, Instant now) {
        while (!recent.isEmpty() && !recent.peekFirst().plus(WINDOW).isAfter(now)) {
            recent.removeFirst();
        }
    }
}
