package com.pela.shared.application.usecase;

import com.pela.shared.application.port.out.AiCallException;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.SleepPort;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.EnumSet;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.DoubleSupplier;
import java.util.function.Supplier;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Thử lại lời gọi AI theo {@link AiCallException}. Mặc định chỉ thử lại khi RATE_LIMITED:
 * <ul>
 * <li>Gemini gửi RetryInfo hoặc Retry-After thì chờ theo đó, tối đa {@code ai.rate_limit.max_retry_after_ms}.</li>
 * <li>Không có gợi ý thì chờ {@code ai.rate_limit.backoff_ms} × 2^n cộng jitter ngẫu nhiên tới một lần backoff gốc.</li>
 * <li>Tối đa {@code ai.rate_limit.max_retries} lần.</li>
 * </ul>
 * Hết hạn mức theo ngày thì không thử lại. Có hạn chót (ngân sách tạo đề) mà chờ xong sẽ quá hạn thì cũng không thử
 * lại. SAFETY_BLOCKED và INVALID_JSON không bao giờ được thử lại ở đây.
 */
@Component
public class AiRetry {

    static final String MAX_RETRIES_SETTING = "ai.rate_limit.max_retries";
    static final String BACKOFF_MS_SETTING = "ai.rate_limit.backoff_ms";
    static final String MAX_RETRY_AFTER_MS_SETTING = "ai.rate_limit.max_retry_after_ms";
    static final String REQUEST_MAX_WAIT_MS_SETTING = "ai.rate_limit.request_max_wait_ms";
    static final String QUOTA_RESET_ZONE_SETTING = "ai.quota_reset_timezone";

    /** Lựa chọn cho một lời gọi. */
    public record Options(Integer maxRetries, Instant deadline, Set<AiCallException.Kind> retryOn) {

        /** Thử lại khi RATE_LIMITED theo setting, không có hạn chót. */
        public static Options rateLimit() {
            return new Options(null, null, EnumSet.of(AiCallException.Kind.RATE_LIMITED));
        }

        /** Như {@link #rateLimit()} nhưng phải xong trước {@code deadline}. */
        public static Options rateLimitBefore(Instant deadline) {
            return new Options(null, deadline, EnumSet.of(AiCallException.Kind.RATE_LIMITED));
        }

        /** Tối đa {@code retries} lần cho các loại lỗi {@code kinds}. */
        public static Options upTo(int retries, Set<AiCallException.Kind> kinds) {
            return new Options(retries, null, kinds.isEmpty() ? EnumSet.noneOf(AiCallException.Kind.class)
                    : EnumSet.copyOf(kinds));
        }
    }

    private final SettingsPort settings;
    private final SleepPort sleep;
    private final ClockPort clock;
    private final DoubleSupplier random;

    @Autowired
    public AiRetry(SettingsPort settings, SleepPort sleep, ClockPort clock) {
        this(settings, sleep, clock, () -> ThreadLocalRandom.current().nextDouble());
    }

    public AiRetry(SettingsPort settings, SleepPort sleep, ClockPort clock, DoubleSupplier random) {
        this.settings = settings;
        this.sleep = sleep;
        this.clock = clock;
        this.random = random;
    }

    /**
     * Cho lời gọi nằm trong request web (Admin đang chờ): tối đa 1 lần thử lại, và chỉ khi chờ xong trước hạn
     * {@code ai.rate_limit.request_max_wait_ms}. RetryInfo dài hơn hạn thì báo lỗi ngay. Job nền dùng
     * {@link Options#rateLimit()}.
     */
    public Options duringRequest(Set<AiCallException.Kind> kinds) {
        return new Options(1, clock.now().plusMillis(settings.requiredInt(REQUEST_MAX_WAIT_MS_SETTING)),
                Set.copyOf(kinds));
    }

    public <T> T call(Supplier<T> call, Options options) {
        int maxRetries = options.maxRetries() != null ? options.maxRetries()
                : settings.requiredInt(MAX_RETRIES_SETTING);
        for (int attempt = 0; ; attempt++) {
            try {
                return call.get();
            } catch (AiCallException e) {
                if (attempt >= maxRetries || !retryable(e, options)) {
                    throw e;
                }
                Duration wait = waitBefore(attempt, e);
                if (options.deadline() != null && !clock.now().plus(wait).isBefore(options.deadline())) {
                    throw e;
                }
                sleep.sleep(wait);
            }
        }
    }

    /** Lần chạy lại tiếp theo khi hết hạn mức ngày: 5 phút sau nửa đêm theo {@code ai.quota_reset_timezone}. */
    public Instant nextQuotaReset() {
        ZoneId zone = ZoneId.of(settings.requiredString(QUOTA_RESET_ZONE_SETTING));
        Instant now = clock.now();
        LocalDate today = now.atZone(zone).toLocalDate();
        return today.plusDays(1).atStartOfDay(zone).plusMinutes(5).toInstant();
    }

    /** Thời điểm nên thử lại một việc nền sau lỗi {@code e}, không sớm hơn {@code minDelay}. */
    public Instant retryAt(AiCallException e, Duration minDelay) {
        if (e.kind() == AiCallException.Kind.RATE_LIMITED && e.dailyQuotaExhausted()) {
            return nextQuotaReset();
        }
        Duration hinted = e.retryAfter().orElse(Duration.ZERO);
        return clock.now().plus(hinted.compareTo(minDelay) > 0 ? hinted : minDelay);
    }

    private static boolean retryable(AiCallException e, Options options) {
        if (e.kind() == AiCallException.Kind.SAFETY_BLOCKED || e.kind() == AiCallException.Kind.INVALID_JSON) {
            return false;
        }
        if (e.kind() == AiCallException.Kind.RATE_LIMITED && e.dailyQuotaExhausted()) {
            return false;
        }
        return options.retryOn().contains(e.kind());
    }

    Duration waitBefore(int attempt, AiCallException e) {
        long cap = settings.requiredInt(MAX_RETRY_AFTER_MS_SETTING);
        if (e.retryAfter().isPresent()) {
            return Duration.ofMillis(Math.min(cap, e.retryAfter().get().toMillis()));
        }
        long base = settings.requiredInt(BACKOFF_MS_SETTING);
        long backoff = base * (1L << Math.min(attempt, 20));
        long jitter = (long) (random.getAsDouble() * base);
        return Duration.ofMillis(Math.min(cap, backoff + jitter));
    }
}
