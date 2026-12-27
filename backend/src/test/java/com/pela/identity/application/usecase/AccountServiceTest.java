package com.pela.identity.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pela.identity.application.port.in.AccountUseCase.UsernameRule;
import com.pela.identity.application.port.out.AccountProfilePort;
import com.pela.identity.application.port.out.AccountProfilePort.ProfileChangeTimes;
import com.pela.identity.domain.AccountStatus;
import com.pela.identity.domain.Role;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** API-68: cấu hình username sai trong system_setting không được làm hỏng request. */
class AccountServiceTest {

    private final Map<String, String> values = new HashMap<>(Map.of(
            "profile.name_cooldown_days", "10", "profile.username_cooldown_days", "30",
            "profile.username_pattern", "\"^[a-z]+$\"", "profile.username_min_length", "4",
            "profile.username_max_length", "12", "profile.avatar_max_bytes", "1000", "account.deletion_grace_days", "30"));
    private final SettingsPort settings = key -> Optional.ofNullable(values.get(key));
    private final InMemoryUserAccounts accounts = new InMemoryUserAccounts();
    private final AccountProfilePort profiles = mock(AccountProfilePort.class);
    private final AccountService service = new AccountService(accounts, profiles, mock(AvatarLinks.class), settings,
            () -> Instant.parse("2026-12-22T10:00:00Z"), null, null, null, mock(ReauthGate.class));
    private UUID userId;

    @BeforeEach
    void setUp() {
        userId = accounts.add("a@example.test", Role.LEARNER, AccountStatus.ACTIVE).userId();
        when(profiles.changeTimes(userId)).thenReturn(new ProfileChangeTimes(null, null));
        when(profiles.updateUsername(eq(userId), any(), any())).thenReturn(true);
    }

    @Test
    void validSettingsApplyAndChangesArePickedUp() {
        assertThat(service.profileRules(userId).username()).isEqualTo(new UsernameRule("^[a-z]+$", 4, 12));
        values.put("profile.username_min_length", "6");
        assertThat(service.profileRules(userId).username()).isEqualTo(new UsernameRule("^[a-z]+$", 6, 12));
    }

    @ParameterizedTest
    @CsvSource({
            "profile.username_pattern, '\"^[a-z0-9._+$\"'",
            "profile.username_min_length, 20",
            "profile.username_min_length, 0",
            "profile.username_min_length, '\"abc\"'",
            "profile.username_max_length, ''"})
    void brokenSettingsFallBackToTheDefaultRules(String key, String broken) {
        values.put(key, broken.isEmpty() ? null : broken);

        assertThat(service.profileRules(userId).username()).isEqualTo(new UsernameRule("^[a-z0-9._]+$", 3, 30));
        service.updateProfile(userId, null, "van.huynh_1");
        verify(profiles).updateUsername(eq(userId), eq("van.huynh_1"), any());
        assertThatThrownBy(() -> service.updateProfile(userId, null, "bad name!"))
                .isInstanceOf(ValidationFailedException.class);
    }
}
