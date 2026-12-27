package com.pela.identity.application.usecase;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.pela.identity.application.port.out.ReauthStorePort;
import com.pela.identity.application.port.out.ReauthStorePort.PendingOtp;
import com.pela.identity.application.port.out.UserAccountPort;
import com.pela.identity.domain.ReauthPurpose;
import com.pela.identity.domain.UserAccount;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.EmailPort;
import com.pela.shared.application.port.out.SecureTokenPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.domain.exception.TooManyRequestsException;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ReauthServiceTest {

    private static final UUID USER = UUID.randomUUID();
    private static final Instant NOW = Instant.parse("2026-12-22T00:01:00Z");
    private static final String PURPOSE = ReauthPurpose.values()[0].code();

    private final UserAccountPort accounts = mock(UserAccountPort.class);
    private final ReauthStorePort store = mock(ReauthStorePort.class);
    private final SecureTokenPort tokens = mock(SecureTokenPort.class);
    private final EmailPort email = mock(EmailPort.class);
    private final SettingsPort settings = mock(SettingsPort.class);
    private final ClockPort clock = mock(ClockPort.class);
    private final ReauthService service = new ReauthService(accounts, store, mock(ReauthGate.class),
            mock(Reauthentication.class), tokens, email, settings, clock);

    @BeforeEach
    void setUp() {
        when(accounts.findById(USER)).thenReturn(Optional.of(mock(UserAccount.class)));
        when(settings.requiredInt(anyString())).thenReturn(5);
        when(settings.requiredInt(ReauthService.OTP_RESEND)).thenReturn(60);
        when(tokens.newNumericCode(anyInt())).thenReturn("123456");
        when(clock.now()).thenReturn(NOW);
        // Yêu cầu khác ghi mã trước nên lần ghi này thua
        when(store.saveOtp(eq(USER), eq(PURPOSE), anyString(), any(), any(), any())).thenReturn(false);
    }

    @Test
    void lostRaceReportsRemainingWaitNotTheWholeInterval() {
        when(store.findOtp(USER, PURPOSE)).thenReturn(Optional.empty(),
                Optional.of(new PendingOtp("h", 0, NOW.minusSeconds(15), NOW.plusSeconds(300))));
        assertTooSoon(45L);
    }

    @Test
    void lostRaceWithCodeAlreadyRemovedAsksToRetryInOneSecond() {
        when(store.findOtp(USER, PURPOSE)).thenReturn(Optional.empty());
        assertTooSoon(1L);
    }

    private void assertTooSoon(long seconds) {
        assertThatThrownBy(() -> service.requestOtp(USER, PURPOSE)).isInstanceOf(TooManyRequestsException.class)
                .hasFieldOrPropertyWithValue("details", Map.of("retryAfterSeconds", seconds));
        verifyNoInteractions(email);
    }
}
