package com.pela.identity.application.port.out;

import java.time.Duration;
import java.time.Instant;

/** Giới hạn số lần xin mã khôi phục theo email. Đếm cả email không tồn tại để câu trả lời không để lộ tài khoản. */
public interface RecoveryThrottlePort {

    /**
     * Ghi nhận một lần xin mã nếu còn được phép.
     *
     * @return {@link Duration#ZERO} khi được phép; ngược lại là thời gian phải chờ
     */
    Duration tryAcquire(String email, Duration minInterval, int maxPerHour, Instant now);

    /** Trả lại lượt đã ghi nhận lúc {@code acquiredAt}. */
    void release(String email, Instant acquiredAt);

    /** Bỏ các lần xin đã quá một giờ. */
    void removeExpired(Instant now);
}
