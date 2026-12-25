package com.pela.shared.adapter.out.health;

import com.pela.shared.application.port.out.ClockPort;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.locks.ReentrantLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.actuate.health.Health;
import org.springframework.boot.actuate.health.HealthIndicator;
import org.springframework.boot.actuate.health.Status;

/**
 * Kiểm dịch vụ ngoài cho {@code /actuator/health}. Endpoint này công khai nên kết quả được giữ {@link #TTL}: gọi liên tục
 * không biến thành đăng nhập SMTP hay gọi Supabase liên tục.
 * Endpoint không trả chi tiết (vai trò Admin nằm trong DB, không có trong JWT) nên nguyên nhân DOWN được ghi vào log.
 */
public abstract class CachedHealthIndicator implements HealthIndicator {

    private static final Logger log = LoggerFactory.getLogger(CachedHealthIndicator.class);
    static final Duration TTL = Duration.ofMinutes(2);

    private final ClockPort clock;
    private final ReentrantLock checking = new ReentrantLock();
    private volatile Result last;

    private record Result(Health health, Instant checkedAt) {
    }

    protected CachedHealthIndicator(ClockPort clock) {
        this.clock = clock;
    }

    /** Không đưa thông báo lỗi gốc, tài khoản hay key vào chi tiết. */
    protected abstract Health check();

    @Override
    public final Health health() {
        Result result = last;
        if (fresh(result)) {
            return result.health();
        }
        // Đang có lời gọi khác kiểm lại: dùng tạm kết quả cũ thay vì chờ dịch vụ ngoài; chỉ lần đầu tiên mới phải chờ
        if (result == null) {
            checking.lock();
        } else if (!checking.tryLock()) {
            return result.health();
        }
        try {
            if (!fresh(last)) {
                Health checked = check();
                if (Status.DOWN.equals(checked.getStatus())) {
                    log.warn("{} is DOWN: {}", getClass().getSimpleName(), checked.getDetails());
                }
                last = new Result(checked, clock.now());
            }
            return last.health();
        } finally {
            checking.unlock();
        }
    }

    private boolean fresh(Result result) {
        return result != null && clock.now().isBefore(result.checkedAt().plus(TTL));
    }
}
