package com.pela.identity.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pela.identity.adapter.out.memory.InMemoryPasswordResetSessionAdapter;
import com.pela.identity.adapter.out.memory.InMemoryRecoveryThrottleAdapter;
import com.pela.identity.application.port.out.SupabaseAuthException;
import com.pela.identity.application.port.out.SupabaseAuthException.Reason;
import com.pela.identity.application.port.out.SupabaseAuthPort;
import com.pela.identity.application.port.out.SupabaseAuthPort.LogoutScope;
import com.pela.identity.application.port.out.SupabaseSession;
import com.pela.shared.application.port.out.EmailPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.domain.exception.PelaException;
import com.pela.shared.domain.exception.TooManyRequestsException;
import com.pela.shared.domain.exception.UnauthorizedException;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.support.MutableClock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class PasswordRecoveryServiceTest {

    private static final String EMAIL = "a@example.test";
    private static final UUID USER_ID = UUID.randomUUID();

    private final SupabaseAuthPort auth = mock(SupabaseAuthPort.class);
    private final MutableClock clock = new MutableClock(Instant.parse("2026-11-01T08:00:00Z"));
    private final AtomicInteger tokenCounter = new AtomicInteger();
    private final SettingsPort settings = key -> Optional.ofNullable(
            Map.of("auth.password_reset_ttl_minutes", "10", "auth.password_reset_otp_ttl_minutes", "5",
                    "auth.password_reset_resend_seconds", "60", "auth.password_reset_max_per_hour", "3").get(key));
    private final EmailPort email = mock(EmailPort.class);
    /** Việc nền chỉ chạy khi test gọi runQueued(). */
    private final List<Runnable> queued = new ArrayList<>();
    private boolean queueFull;
    private final PasswordRecoveryService service = new PasswordRecoveryService(auth,
            new InMemoryPasswordResetSessionAdapter(), new InMemoryRecoveryThrottleAdapter(),
            task -> !queueFull && queued.add(task), email, new com.pela.shared.application.port.out.SecureTokenPort() {
                @Override
                public String newToken() {
                    return "reset-token-" + tokenCounter.incrementAndGet();
                }

                @Override
                public String newNumericCode(int digits) {
                    return "0".repeat(digits);
                }
            },
            settings, clock);

    private void recoveryOtpAccepted(String recoveryAccessToken) {
        when(auth.verifyRecoveryOtp(EMAIL, "123456"))
                .thenReturn(new SupabaseSession(recoveryAccessToken, "r", 3600, "bearer", USER_ID, true));
    }

    private void runQueued() {
        List.copyOf(queued).forEach(Runnable::run);
        queued.clear();
    }

    private static String code(Throwable t) {
        return ((PelaException) t).code();
    }

    @Test
    void requestResetEmailsTheCodeToTheNormalizedAddress() {
        when(auth.issueRecoveryCode(EMAIL)).thenReturn("654321");

        service.requestReset(" A@Example.test ");
        // Trả lời trước khi gọi Supabase: thời gian không để lộ email có tài khoản
        verify(auth, never()).issueRecoveryCode(anyString());
        runQueued();

        verify(email).send(EMAIL, "password-reset-otp",
                Map.of("email", EMAIL, "otp", "654321", "expires_minutes", "5"));
    }

    /** Email không tồn tại cũng bị giới hạn như email có thật, nên 429 không để lộ tài khoản. */
    @Test
    void repeatedRequestsAreLimitedForKnownAndUnknownEmails() {
        when(auth.issueRecoveryCode("x@example.test")).thenThrow(new SupabaseAuthException(Reason.USER_NOT_FOUND, "x"));
        when(auth.issueRecoveryCode(EMAIL)).thenReturn("654321");
        for (String address : new String[] {EMAIL, "x@example.test"}) {
            service.requestReset(address);
            assertThatThrownBy(() -> service.requestReset(address)).isInstanceOf(TooManyRequestsException.class)
                    .satisfies(e -> assertThat(code(e)).isEqualTo("OTP_RESEND_TOO_SOON"));
        }
        for (int i = 0; i < 2; i++) {
            clock.advance(Duration.ofSeconds(61));
            service.requestReset(EMAIL);
        }
        clock.advance(Duration.ofSeconds(61)); // đủ khoảng chờ nhưng đã 3 lần trong một giờ
        assertThatThrownBy(() -> service.requestReset(EMAIL)).isInstanceOf(TooManyRequestsException.class);
        clock.advance(Duration.ofHours(1));
        service.requestReset(EMAIL);
        runQueued();
        verify(email, times(4)).send(anyString(), anyString(), org.mockito.ArgumentMatchers.anyMap());
    }

    @Test
    void onlyProviderFailuresGiveTheTurnBack() {
        for (Reason reason : List.of(Reason.UNAVAILABLE, Reason.RATE_LIMITED)) {
            doThrow(new SupabaseAuthException(reason, "x")).when(auth).issueRecoveryCode("y@example.test");
            service.requestReset("y@example.test");
            runQueued();
        }
        service.requestReset("y@example.test"); // không phải chờ 60 giây

        // Hai trường hợp này phải giống nhau, nếu không lần xin sau sẽ để lộ email nào có tài khoản
        doThrow(new SupabaseAuthException(Reason.USER_NOT_FOUND, "x")).when(auth).issueRecoveryCode("x@example.test");
        when(auth.issueRecoveryCode(EMAIL)).thenReturn("654321");
        doThrow(new EmailPort.EmailException("x", null)).when(email).send(anyString(), anyString(), org.mockito.ArgumentMatchers.anyMap());
        for (String address : List.of("x@example.test", EMAIL)) {
            service.requestReset(address);
            runQueued();
            assertThatThrownBy(() -> service.requestReset(address)).isInstanceOf(TooManyRequestsException.class);
        }
    }

    @Test
    void fullQueueIs503AndDoesNotUseTheTurn() {
        queueFull = true;
        assertThatThrownBy(() -> service.requestReset(EMAIL))
                .satisfies(e -> assertThat(code(e)).isEqualTo("AUTH_PROVIDER_UNAVAILABLE"));
        queueFull = false;
        service.requestReset(EMAIL);
        assertThat(queued).hasSize(1);
    }

    @Test
    void verifyCodeReturnsRandomTokenNotRecoveryAccessToken() {
        recoveryOtpAccepted("recovery-access-token");

        var token = service.verifyCode(EMAIL, "123456");

        assertThat(token.token()).isEqualTo("reset-token-1").isNotEqualTo("recovery-access-token");
        assertThat(token.expiresInSeconds()).isEqualTo(600);
        assertThat(token.toString()).doesNotContain("reset-token-1", "recovery-access-token");
    }

    @Test
    void wrongOrExpiredCodeIs422InvalidOtp() {
        when(auth.verifyRecoveryOtp(anyString(), anyString())).thenThrow(new SupabaseAuthException(Reason.INVALID_OTP, "x"));

        assertThatThrownBy(() -> service.verifyCode(EMAIL, "000000"))
                .isInstanceOf(ValidationFailedException.class)
                .satisfies(e -> assertThat(code(e)).isEqualTo("INVALID_OTP"));
    }

    @Test
    void resetUsesServerSideRecoverySessionThenRevokesIt() {
        recoveryOtpAccepted("recovery-access-token");
        String resetToken = service.verifyCode(EMAIL, "123456").token();

        service.resetPassword(resetToken, "NewSecret1", "NewSecret1");

        verify(auth).updatePassword("recovery-access-token", "NewSecret1");
        verify(auth).logout("recovery-access-token", LogoutScope.LOCAL);
    }

    @Test
    void resetTokenWorksOnlyOnce() {
        recoveryOtpAccepted("recovery-access-token");
        String resetToken = service.verifyCode(EMAIL, "123456").token();
        service.resetPassword(resetToken, "NewSecret1", "NewSecret1");

        assertThatThrownBy(() -> service.resetPassword(resetToken, "NewSecret2", "NewSecret2"))
                .isInstanceOf(UnauthorizedException.class)
                .satisfies(e -> assertThat(code(e)).isEqualTo("INVALID_RESET_TOKEN"));
        verify(auth, times(1)).updatePassword(anyString(), anyString());
    }

    @Test
    void resetTokenExpiresAfterTtl() {
        recoveryOtpAccepted("recovery-access-token");
        String resetToken = service.verifyCode(EMAIL, "123456").token();

        clock.advance(Duration.ofMinutes(10));

        assertThatThrownBy(() -> service.resetPassword(resetToken, "NewSecret1", "NewSecret1"))
                .satisfies(e -> assertThat(code(e)).isEqualTo("INVALID_RESET_TOKEN"));
        verify(auth, never()).updatePassword(anyString(), anyString());
        verify(auth).logout("recovery-access-token", LogoutScope.LOCAL);
    }

    @Test
    void unknownTokenIs401() {
        assertThatThrownBy(() -> service.resetPassword("made-up", "NewSecret1", "NewSecret1"))
                .satisfies(e -> assertThat(code(e)).isEqualTo("INVALID_RESET_TOKEN"));
    }

    @Test
    void newVerificationReplacesAndRevokesPreviousRecoverySession() {
        recoveryOtpAccepted("first-recovery");
        String first = service.verifyCode(EMAIL, "123456").token();
        recoveryOtpAccepted("second-recovery");
        String second = service.verifyCode(EMAIL, "123456").token();

        verify(auth).logout("first-recovery", LogoutScope.LOCAL);
        assertThatThrownBy(() -> service.resetPassword(first, "NewSecret1", "NewSecret1"))
                .satisfies(e -> assertThat(code(e)).isEqualTo("INVALID_RESET_TOKEN"));
        service.resetPassword(second, "NewSecret1", "NewSecret1");
        verify(auth).updatePassword("second-recovery", "NewSecret1");
    }

    @Test
    void passwordRejectedBySupabaseKeepsTokenForRetry() {
        recoveryOtpAccepted("recovery-access-token");
        String resetToken = service.verifyCode(EMAIL, "123456").token();
        doThrow(new SupabaseAuthException(Reason.SAME_PASSWORD, "x"))
                .when(auth).updatePassword("recovery-access-token", "OldSecret1");

        assertThatThrownBy(() -> service.resetPassword(resetToken, "OldSecret1", "OldSecret1"))
                .satisfies(e -> assertThat(code(e)).isEqualTo("SAME_PASSWORD"));

        service.resetPassword(resetToken, "NewSecret1", "NewSecret1");
        verify(auth).updatePassword("recovery-access-token", "NewSecret1");
    }

    @Test
    void localValidationFailsBeforeConsumingToken() {
        recoveryOtpAccepted("recovery-access-token");
        String resetToken = service.verifyCode(EMAIL, "123456").token();

        assertThatThrownBy(() -> service.resetPassword(resetToken, "short", "short")).isInstanceOf(ValidationFailedException.class);
        assertThatThrownBy(() -> service.resetPassword(resetToken, "NewSecret1", "NewSecret2")).isInstanceOf(ValidationFailedException.class);

        service.resetPassword(resetToken, "NewSecret1", "NewSecret1");
        verify(auth, times(1)).updatePassword("recovery-access-token", "NewSecret1");
    }

    @Test
    void purgeExpiredRevokesRecoverySessions() {
        recoveryOtpAccepted("recovery-access-token");
        service.verifyCode(EMAIL, "123456");

        clock.advance(Duration.ofMinutes(9));
        service.purgeExpired();
        verify(auth, never()).logout(anyString(), org.mockito.ArgumentMatchers.any());

        clock.advance(Duration.ofMinutes(1));
        service.purgeExpired();
        verify(auth).logout("recovery-access-token", LogoutScope.LOCAL);
    }
}
