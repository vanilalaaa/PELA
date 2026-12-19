package com.pela.identity.application.port.out;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/** Lưu hash reauthToken và OTP xác thực lại (ADR 0013). */
public interface ReauthStorePort {

    /** Lưu token mới; đồng thời dọn token đã dùng hoặc đã hết hạn của user. */
    void saveToken(UUID userId, String purpose, String tokenHash, Instant expiresAt, Instant now);

    /** Đánh dấu đã dùng nếu token khớp user + purpose, chưa dùng và còn hạn; trả false nếu không. */
    boolean consumeToken(UUID userId, String purpose, String tokenHash, Instant now);

    Optional<PendingOtp> findOtp(UUID userId, String purpose);

    /** Ghi (thay) OTP của user + purpose, đặt lại số lần sai. */
    void saveOtp(UUID userId, String purpose, String codeHash, Instant sentAt, Instant expiresAt);

    /** Tăng số lần sai, trả giá trị mới. */
    int incrementOtpAttempts(UUID userId, String purpose);

    void deleteOtp(UUID userId, String purpose);

    record PendingOtp(String codeHash, int attempts, Instant sentAt, Instant expiresAt) {

        @Override
        public String toString() {
            return "PendingOtp[attempts=" + attempts + ", expiresAt=" + expiresAt + "]";
        }
    }
}
