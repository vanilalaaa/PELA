package com.pela.identity.application.usecase;

import com.pela.identity.application.port.in.ReauthUseCase;
import com.pela.identity.application.port.out.ReauthStorePort;
import com.pela.identity.application.port.out.ReauthStorePort.PendingOtp;
import com.pela.identity.application.port.out.SupabaseAuthPort.LogoutScope;
import com.pela.identity.application.port.out.UserAccountPort;
import com.pela.identity.domain.ReauthPurpose;
import com.pela.identity.domain.SecretHash;
import com.pela.identity.domain.UserAccount;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.EmailPort;
import com.pela.shared.application.port.out.SecureTokenPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.ServiceUnavailableException;
import com.pela.shared.domain.exception.TooManyRequestsException;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * ADR 0013: mật khẩu sai tính chung bộ đếm khoá đăng nhập (SEC-5, qua {@link Reauthentication}); OTP sai
 * {@code reauth.otp_max_attempts} lần thì bị huỷ. Token và OTP chỉ lưu dạng hash.
 */
@Service
public class ReauthService implements ReauthUseCase {

    private static final Logger log = LoggerFactory.getLogger(ReauthService.class);
    static final String TOKEN_TTL = "reauth.token_ttl_minutes";
    static final String OTP_TTL = "reauth.otp_ttl_minutes";
    static final String OTP_MAX_ATTEMPTS = "reauth.otp_max_attempts";
    static final String OTP_RESEND = "reauth.otp_resend_seconds";
    static final int OTP_DIGITS = 6;

    private final UserAccountPort accounts;
    private final ReauthStorePort store;
    private final ReauthGate gate;
    private final Reauthentication passwords;
    private final SecureTokenPort tokens;
    private final EmailPort email;
    private final SettingsPort settings;
    private final ClockPort clock;

    ReauthService(UserAccountPort accounts, ReauthStorePort store, ReauthGate gate, Reauthentication passwords,
            SecureTokenPort tokens, EmailPort email, SettingsPort settings, ClockPort clock) {
        this.accounts = accounts;
        this.store = store;
        this.gate = gate;
        this.passwords = passwords;
        this.tokens = tokens;
        this.email = email;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public ReauthToken reauthenticate(UUID userId, String rawPurpose, String password, String otp) {
        ReauthPurpose purpose = purpose(rawPurpose);
        boolean hasPassword = password != null && !password.isEmpty();
        boolean hasOtp = otp != null && !otp.isEmpty();
        if (hasPassword == hasOtp) {
            throw new ValidationFailedException("VALIDATION_FAILED", "Send exactly one of password or otp",
                    List.of(Map.of("field", "password", "message", "send exactly one of password or otp")));
        }
        UserAccount account = load(userId);
        if (!purpose.allowedWithoutPassword() || hasPassword) {
            gate.requirePassword(userId);
        }
        if (hasPassword) {
            passwords.release(passwords.verify(account, password, "password"), LogoutScope.LOCAL);
        } else {
            verifyOtp(userId, purpose, otp);
        }
        Instant now = clock.now();
        Instant expiresAt = now.plus(Duration.ofMinutes(settings.requiredInt(TOKEN_TTL)));
        String token = tokens.newToken();
        store.saveToken(userId, purpose.code(), ReauthGate.hash(token), expiresAt, now);
        return new ReauthToken(token, expiresAt);
    }

    @Override
    public Instant requestOtp(UUID userId, String rawPurpose) {
        ReauthPurpose purpose = purpose(rawPurpose);
        UserAccount account = load(userId);
        if (!purpose.allowedWithoutPassword()) {
            gate.requirePassword(userId);
        }
        Instant now = clock.now();
        long resendSeconds = settings.requiredInt(OTP_RESEND);
        long wait = resendWaitSeconds(userId, purpose, resendSeconds, now);
        if (wait > 0) {
            throw resendTooSoon(wait);
        }
        int ttlMinutes = settings.requiredInt(OTP_TTL);
        Instant expiresAt = now.plus(Duration.ofMinutes(ttlMinutes));
        String code = tokens.newNumericCode(OTP_DIGITS);
        if (!store.saveOtp(userId, purpose.code(), otpHash(userId, purpose, code), now, expiresAt,
                now.minusSeconds(resendSeconds))) {
            // Hai yêu cầu cùng lúc: chỉ một yêu cầu được gửi mã
            throw resendTooSoon(Math.max(1, resendWaitSeconds(userId, purpose, resendSeconds, clock.now())));
        }
        try {
            email.send(account.email(), "reauth-otp", Map.of("otp", code,
                    "expires_minutes", String.valueOf(ttlMinutes), "action_label", purpose.label()));
        } catch (EmailPort.EmailException ex) {
            log.warn("Reauth OTP email failed: userId={}", userId);
            store.deleteOtp(userId, purpose.code());
            throw new ServiceUnavailableException("EMAIL_UNAVAILABLE", "Email could not be sent", null);
        }
        return expiresAt;
    }

    /** Số giây còn phải chờ tính từ mã đã gửi gần nhất; ≤ 0 = gửi được ngay. */
    private long resendWaitSeconds(UUID userId, ReauthPurpose purpose, long resendSeconds, Instant now) {
        return store.findOtp(userId, purpose.code())
                .map(previous -> resendSeconds - Duration.between(previous.sentAt(), now).toSeconds())
                .orElse(0L);
    }

    private void verifyOtp(UUID userId, ReauthPurpose purpose, String otp) {
        int max = settings.requiredInt(OTP_MAX_ATTEMPTS);
        PendingOtp pending = store.claimOtpAttempt(userId, purpose.code(), max, clock.now())
                .orElseThrow(ReauthService::otpExpired);
        if (SecretHash.matches(pending.codeHash(), otpHash(userId, purpose, otp))) {
            if (!store.consumeOtp(userId, purpose.code(), pending.codeHash())) {
                throw otpExpired();
            }
            return;
        }
        // Hết lượt thì giữ dòng OTP (không dùng được nữa) để khoảng chờ gửi lại vẫn còn hiệu lực
        throw new ValidationFailedException("INVALID_OTP", "Code is incorrect",
                Map.of("field", "otp", "attemptsLeft", Math.max(0, max - pending.attempts())));
    }

    private static TooManyRequestsException resendTooSoon(long retryAfterSeconds) {
        return new TooManyRequestsException("OTP_RESEND_TOO_SOON", "Please wait before requesting a new code",
                Map.of("retryAfterSeconds", retryAfterSeconds));
    }

    private static ValidationFailedException otpExpired() {
        return new ValidationFailedException("OTP_EXPIRED", "No valid code; request a new one",
                List.of(Map.of("field", "otp", "message", "expired")));
    }

    private static String otpHash(UUID userId, ReauthPurpose purpose, String code) {
        return SecretHash.of(userId.toString(), purpose.code(), code);
    }

    private static ReauthPurpose purpose(String raw) {
        return ReauthPurpose.fromCode(raw).orElseThrow(() -> new ValidationFailedException("VALIDATION_FAILED",
                "Unknown purpose", List.of(Map.of("field", "purpose", "message", "is not supported"))));
    }

    private UserAccount load(UUID userId) {
        return accounts.findById(userId).orElseThrow(() -> new NotFoundException("Account not found"));
    }
}
