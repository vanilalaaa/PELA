package com.pela.challenge.application.usecase;

import com.pela.identity.application.port.in.GetCurrentUserUseCase;
import com.pela.shared.application.port.out.ClockPort;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Ngày local của learner (users.timezone), BR-5. Múi giờ không hợp lệ → Asia/Ho_Chi_Minh (mặc định cột). */
@Component
class ChallengeClock {

    static final ZoneId FALLBACK_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final GetCurrentUserUseCase users;
    private final ClockPort clock;

    ChallengeClock(GetCurrentUserUseCase users, ClockPort clock) {
        this.users = users;
        this.clock = clock;
    }

    Instant now() {
        return clock.now();
    }

    LocalDate today(UUID userId) {
        return dateOf(userId, clock.now());
    }

    LocalDate dateOf(UUID userId, Instant at) {
        ZoneId zone;
        try {
            zone = ZoneId.of(users.currentUser(userId).timezone());
        } catch (Exception e) {
            zone = FALLBACK_ZONE;
        }
        return LocalDate.ofInstant(at, zone);
    }
}
