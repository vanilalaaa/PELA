package com.pela.shared.adapter.out.health;

import com.pela.shared.application.port.out.ClockPort;
import java.time.Duration;
import java.time.Instant;
import org.springframework.boot.actuate.health.Health;
import org.springframework.boot.actuate.health.HealthIndicator;

/**
 * Kiểm dịch vụ ngoài cho {@code /actuator/health}. Endpoint này công khai nên kết quả được giữ {@link #TTL}: gọi liên tục
 * không biến thành đăng nhập SMTP hay gọi Supabase liên tục.
 */
public abstract class CachedHealthIndicator implements HealthIndicator {

    static final Duration TTL = Duration.ofMinutes(2);

    private final ClockPort clock;
    private Health last;
    private Instant checkedAt;

    protected CachedHealthIndicator(ClockPort clock) {
        this.clock = clock;
    }

    /** Không đưa thông báo lỗi gốc, tài khoản hay key vào chi tiết. */
    protected abstract Health check();

    @Override
    public final synchronized Health health() {
        Instant now = clock.now();
        if (last == null || !now.isBefore(checkedAt.plus(TTL))) {
            last = check();
            checkedAt = now;
        }
        return last;
    }
}
