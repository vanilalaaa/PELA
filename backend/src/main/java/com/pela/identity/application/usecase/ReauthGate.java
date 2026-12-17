package com.pela.identity.application.usecase;

import com.pela.identity.application.port.out.ReauthStorePort;
import com.pela.identity.application.port.out.AccountProfilePort;
import com.pela.identity.domain.ReauthPurpose;
import com.pela.identity.domain.SecretHash;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.UnauthorizedException;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** ADR 0013: kiểm và tiêu thụ reauthToken; kiểm tài khoản có mật khẩu hay chỉ đăng nhập Google. */
@Component
class ReauthGate {

    private final ReauthStorePort store;
    private final AccountProfilePort profiles;
    private final ClockPort clock;

    ReauthGate(ReauthStorePort store, AccountProfilePort profiles, ClockPort clock) {
        this.store = store;
        this.profiles = profiles;
        this.clock = clock;
    }

    /** Token thiếu, sai, đã dùng, hết hạn hoặc khác purpose → 401 REAUTH_REQUIRED. */
    void consume(UUID userId, ReauthPurpose purpose, String reauthToken) {
        if (reauthToken == null || reauthToken.isBlank()
                || !store.consumeToken(userId, purpose.code(), hash(reauthToken), clock.now())) {
            throw new UnauthorizedException("REAUTH_REQUIRED", "Re-authentication is required", null);
        }
    }

    boolean hasPassword(UUID userId) {
        return profiles.hasPasswordIdentity(userId);
    }

    /** R1.0: tài khoản chỉ Google không đổi email / đổi hoặc đặt mật khẩu → 409 PASSWORD_NOT_SET. */
    void requirePassword(UUID userId) {
        if (!hasPassword(userId)) {
            throw passwordNotSet();
        }
    }

    static ConflictException passwordNotSet() {
        return new ConflictException("PASSWORD_NOT_SET", "Account has no password (social sign-in only)", null);
    }

    static String hash(String token) {
        return SecretHash.of(token);
    }
}
