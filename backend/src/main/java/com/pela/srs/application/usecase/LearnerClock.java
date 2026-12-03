package com.pela.srs.application.usecase;

import com.pela.identity.application.port.in.GetCurrentUserUseCase;
import com.pela.shared.application.port.out.ClockPort;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Ngày local của learner (users.timezone), BR-5. Múi giờ không hợp lệ → Asia/Ho_Chi_Minh (mặc định cột). */
@Component
public class LearnerClock {

    static final ZoneId FALLBACK_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final GetCurrentUserUseCase users;
    private final ClockPort clock;

    public LearnerClock(GetCurrentUserUseCase users, ClockPort clock) {
        this.users = users;
        this.clock = clock;
    }

    public Instant now() {
        return clock.now();
    }

    public ZoneId zoneOf(UUID userId) {
        try {
            return ZoneId.of(users.currentUser(userId).timezone());
        } catch (Exception e) {
            return FALLBACK_ZONE;
        }
    }

    public LocalDate today(UUID userId) {
        return LocalDate.ofInstant(clock.now(), zoneOf(userId));
    }
}
