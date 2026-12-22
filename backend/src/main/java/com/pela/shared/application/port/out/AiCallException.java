package com.pela.shared.application.port.out;

import java.time.Duration;
import java.util.Optional;

/** Lỗi khi gọi nhà cung cấp AI (LLM, embedding, TTS), đã phân loại để use case chọn fallback (BR-7). */
public class AiCallException extends RuntimeException {

    public enum Kind {
        /** Quá thời gian chờ cho phép. */
        TIMEOUT,
        /** Output không parse được hoặc không qua Bean Validation — không dùng output này. */
        INVALID_JSON,
        /** Bị bộ lọc an toàn chặn (prompt hoặc output). */
        SAFETY_BLOCKED,
        /** Vượt hạn mức gọi (HTTP 429). */
        RATE_LIMITED,
        /** Lỗi khác từ phía nhà cung cấp hoặc kết nối. */
        UPSTREAM_ERROR
    }

    private final Kind kind;
    private final transient Duration retryAfter;
    private final boolean dailyQuotaExhausted;

    public AiCallException(Kind kind, String message) {
        this(kind, message, null);
    }

    public AiCallException(Kind kind, String message, Throwable cause) {
        this(kind, message, cause, null, false);
    }

    /**
     * @param retryAfter          thời gian chờ nhà cung cấp gợi ý (RetryInfo / Retry-After); null = không có
     * @param dailyQuotaExhausted hết hạn mức theo ngày (quota PerDay): thử lại trong ngày là vô ích
     */
    public AiCallException(Kind kind, String message, Throwable cause, Duration retryAfter,
            boolean dailyQuotaExhausted) {
        super(message, cause);
        this.kind = kind;
        this.retryAfter = retryAfter;
        this.dailyQuotaExhausted = dailyQuotaExhausted;
    }

    public Kind kind() {
        return kind;
    }

    public Optional<Duration> retryAfter() {
        return Optional.ofNullable(retryAfter);
    }

    /** Chỉ có nghĩa khi {@link #kind()} = RATE_LIMITED. */
    public boolean dailyQuotaExhausted() {
        return dailyQuotaExhausted;
    }
}
