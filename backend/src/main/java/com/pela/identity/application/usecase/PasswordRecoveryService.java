package com.pela.identity.application.usecase;

import com.pela.identity.application.port.in.PasswordRecoveryUseCase;
import com.pela.identity.application.port.out.PasswordResetSessionPort;
import com.pela.identity.application.port.out.PasswordResetSessionPort.PendingPasswordReset;
import com.pela.identity.application.port.out.RecoveryQueuePort;
import com.pela.identity.application.port.out.RecoveryThrottlePort;
import com.pela.identity.application.port.out.SupabaseAuthException;
import com.pela.identity.application.port.out.SupabaseAuthException.Reason;
import com.pela.identity.application.port.out.SupabaseAuthPort;
import com.pela.identity.application.port.out.SupabaseAuthPort.LogoutScope;
import com.pela.identity.application.port.out.SupabaseSession;
import com.pela.identity.domain.PasswordPolicy;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.EmailPort;
import com.pela.shared.application.port.out.SecureTokenPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.domain.exception.TooManyRequestsException;
import com.pela.shared.domain.exception.UnauthorizedException;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Auth.Recover: Supabase cấp mã 6 số (hạn 5 phút cấu hình ở Supabase Auth), backend gửi email (ADR 0016). Mã đúng → backend giữ phiên
 * khôi phục phía server và trả cho client reset token ngẫu nhiên dùng một lần; đặt mật khẩu mới theo
 * Auth.Register.Validate.
 */
@Service
public class PasswordRecoveryService implements PasswordRecoveryUseCase {

    private static final Logger log = LoggerFactory.getLogger(PasswordRecoveryService.class);
    static final String RESET_TTL_SETTING = "auth.password_reset_ttl_minutes";
    static final String OTP_TTL_SETTING = "auth.password_reset_otp_ttl_minutes";
    static final String RESEND_SETTING = "auth.password_reset_resend_seconds";
    static final String MAX_PER_HOUR_SETTING = "auth.password_reset_max_per_hour";

    private final SupabaseAuthPort auth;
    private final PasswordResetSessionPort sessions;
    private final RecoveryThrottlePort throttle;
    private final RecoveryQueuePort queue;
    private final EmailPort email;
    private final SecureTokenPort tokens;
    private final SettingsPort settings;
    private final ClockPort clock;

    public PasswordRecoveryService(SupabaseAuthPort auth, PasswordResetSessionPort sessions,
            RecoveryThrottlePort throttle, RecoveryQueuePort queue, EmailPort email, SecureTokenPort tokens, SettingsPort settings, ClockPort clock) {
        this.auth = auth;
        this.sessions = sessions;
        this.throttle = throttle;
        this.queue = queue;
        this.email = email;
        this.tokens = tokens;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public void requestReset(String rawEmail) {
        String address = AuthService.normalize(rawEmail);
        Instant now = clock.now();
        Duration wait = throttle.tryAcquire(address, Duration.ofSeconds(settings.requiredInt(RESEND_SETTING)),
                settings.requiredInt(MAX_PER_HOUR_SETTING), now);
        if (wait.isPositive()) {
            throw new TooManyRequestsException("OTP_RESEND_TOO_SOON", "Please wait before requesting a new code",
                    Map.of("retryAfterSeconds", wait.toSeconds() + 1));
        }
        // Gọi Supabase lẫn SMTP đều ở nền: Supabase trả lời nhanh hơn với email không có tài khoản, chờ ở đây là để lộ
        if (!queue.submit(() -> issueAndSend(address, now))) {
            throttle.release(address, now);
            throw AuthErrors.fromSupabase(new SupabaseAuthException(Reason.UNAVAILABLE, "Recovery queue is full"));
        }
    }

    private void issueAndSend(String address, Instant requestedAt) {
        String code;
        try {
            code = auth.issueRecoveryCode(address);
        } catch (SupabaseAuthException ex) {
            if (ex.reason() == Reason.RATE_LIMITED || ex.reason() == Reason.UNAVAILABLE) {
                // Lỗi hạ tầng không phải của người dùng: trả lại lượt để bấm gửi lại được ngay
                throttle.release(address, requestedAt);
            }
            if (ex.reason() != Reason.USER_NOT_FOUND) {
                log.warn("Recovery code was not issued: reason={}", ex.reason());
            }
            return;
        }
        try {
            email.send(address, "password-reset-otp", Map.of("email", address, "otp", code,
                    "expires_minutes", String.valueOf(settings.requiredInt(OTP_TTL_SETTING))));
        } catch (EmailPort.EmailException ex) {
            // Không trả lại lượt: chỉ email có tài khoản mới tới bước này, trả lại là để lộ
            log.warn("Recovery code email failed");
        }
    }

    @Override
    public ResetToken verifyCode(String email, String code) {
        SupabaseSession session;
        try {
            session = auth.verifyRecoveryOtp(AuthService.normalize(email), code);
        } catch (SupabaseAuthException ex) {
            throw AuthErrors.fromSupabase(ex);
        }
        Duration ttl = Duration.ofMinutes(settings.requiredInt(RESET_TTL_SETTING));
        String resetToken = tokens.newToken();
        sessions.save(resetToken, new PendingPasswordReset(session.userId(), session.accessToken(), clock.now().plus(ttl)))
                .ifPresent(this::revokeQuietly);
        return new ResetToken(resetToken, ttl.toSeconds());
    }

    @Override
    public void resetPassword(String resetToken, String newPassword, String passwordConfirmation) {
        List<String> violations = PasswordPolicy.violations(newPassword);
        if (!violations.isEmpty()) {
            throw AuthErrors.invalidPassword("newPassword", violations);
        }
        if (!Objects.equals(newPassword, passwordConfirmation)) {
            throw AuthErrors.passwordMismatch();
        }
        // Lấy ra là xoá luôn: token chỉ dùng được một lần
        PendingPasswordReset pending = sessions.take(resetToken).orElseThrow(PasswordRecoveryService::invalidResetToken);
        if (pending.isExpiredAt(clock.now())) {
            revokeQuietly(pending);
            throw invalidResetToken();
        }
        try {
            auth.updatePassword(pending.recoveryAccessToken(), newPassword);
        } catch (SupabaseAuthException ex) {
            if (ex.reason() == Reason.INVALID_ACCESS_TOKEN) {
                throw invalidResetToken();
            }
            // Mật khẩu bị Supabase từ chối (yếu / trùng) hay lỗi tạm thời: trả token lại để người dùng thử tiếp
            sessions.save(resetToken, pending);
            throw AuthErrors.fromSupabase(ex);
        }
        revokeQuietly(pending);
    }

    @Override
    public void purgeExpired() {
        throttle.removeExpired(clock.now());
        sessions.removeExpired(clock.now()).forEach(this::revokeQuietly);
    }

    private static UnauthorizedException invalidResetToken() {
        return new UnauthorizedException("INVALID_RESET_TOKEN", "Reset token is invalid or expired", null);
    }

    private void revokeQuietly(PendingPasswordReset pending) {
        try {
            auth.logout(pending.recoveryAccessToken(), LogoutScope.LOCAL);
        } catch (SupabaseAuthException ignored) {
            // Phiên khôi phục tự hết hạn theo JWT
        }
    }
}
