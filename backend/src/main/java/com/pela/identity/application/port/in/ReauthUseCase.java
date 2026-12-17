package com.pela.identity.application.port.in;

import java.time.Instant;
import java.util.UUID;

/** ADR 0013: xác thực lại bằng mật khẩu hoặc OTP email, cấp reauthToken dùng một lần cho một purpose. */
public interface ReauthUseCase {

    /** Gửi đúng một trong {@code password} và {@code otp}. */
    ReauthToken reauthenticate(UUID userId, String purpose, String password, String otp);

    /** Gửi OTP 6 số tới email tài khoản; trả thời điểm OTP hết hạn. */
    Instant requestOtp(UUID userId, String purpose);

    record ReauthToken(String reauthToken, Instant expiresAt) {

        @Override
        public String toString() {
            return "ReauthToken[***, expiresAt=" + expiresAt + "]";
        }
    }
}
