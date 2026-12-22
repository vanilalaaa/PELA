package com.pela.shared.adapter.out;

import com.pela.shared.application.port.out.SleepPort;
import java.time.Duration;
import org.springframework.stereotype.Component;

@Component
public class ThreadSleepAdapter implements SleepPort {

    @Override
    public void sleep(Duration duration) {
        if (duration.isNegative() || duration.isZero()) {
            return;
        }
        try {
            Thread.sleep(duration);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
