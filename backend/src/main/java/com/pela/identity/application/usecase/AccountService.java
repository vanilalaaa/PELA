package com.pela.identity.application.usecase;

import com.pela.identity.application.port.in.AccountUseCase;
import com.pela.identity.application.port.out.AccountProfilePort;
import com.pela.identity.application.port.out.AccountProfilePort.ProfileChangeTimes;
import com.pela.identity.application.port.out.UserAccountPort;
import com.pela.identity.domain.ProfileChangePolicy;
import com.pela.identity.domain.UserAccount;
import com.pela.identity.domain.Username;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** UC-04: xem tài khoản, đổi tên hiển thị và username theo thời gian chờ BR-32. */
@Service
public class AccountService implements AccountUseCase {

    static final String NAME_COOLDOWN_SETTING = "profile.name_cooldown_days";
    static final String USERNAME_COOLDOWN_SETTING = "profile.username_cooldown_days";
    static final int FULL_NAME_MAX = 100;

    private final UserAccountPort accounts;
    private final AccountProfilePort profiles;
    private final AvatarLinks avatars;
    private final SettingsPort settings;
    private final ClockPort clock;

    AccountService(UserAccountPort accounts, AccountProfilePort profiles, AvatarLinks avatars, SettingsPort settings,
            ClockPort clock) {
        this.accounts = accounts;
        this.profiles = profiles;
        this.avatars = avatars;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public AccountView account(UUID userId) {
        return view(load(userId), clock.now());
    }

    @Override
    public AccountView updateProfile(UUID userId, String rawFullName, String rawUsername) {
        UserAccount account = load(userId);
        Instant now = clock.now();
        ProfileChangePolicy policy = policy();
        ProfileChangeTimes times = profiles.changeTimes(userId);

        String fullName = rawFullName == null ? null : rawFullName.trim();
        boolean nameChanged = fullName != null && !fullName.equals(account.fullName());
        String username = rawUsername == null ? null : Username.normalize(rawUsername);
        boolean usernameChanged = username != null && !username.equals(account.username());

        if (nameChanged && (fullName.isEmpty() || fullName.length() > FULL_NAME_MAX)) {
            throw invalid("fullName", "must be 1-" + FULL_NAME_MAX + " characters");
        }
        if (usernameChanged && !Username.isValid(username)) {
            throw invalid("username", "must be " + Username.MIN_LENGTH + "-" + Username.MAX_LENGTH
                    + " characters of a-z, 0-9, '.' or '_'");
        }
        // Kiểm tra cả hai thời gian chờ trước khi ghi để không đổi một nửa
        if (nameChanged) {
            requireAvailable("fullName", policy.nameChangeableAt(times.fullNameChangedAt(), now));
        }
        if (usernameChanged) {
            requireAvailable("username", policy.usernameChangeableAt(times.usernameChangedAt(), now));
        }
        if (usernameChanged && !profiles.updateUsername(userId, username, now)) {
            throw new ConflictException("USERNAME_TAKEN", "Username is already taken",
                    Map.of("field", "username"));
        }
        if (nameChanged) {
            profiles.updateFullName(userId, fullName, now);
        }
        return view(load(userId), now);
    }

    private AccountView view(UserAccount account, Instant now) {
        ProfileChangePolicy policy = policy();
        ProfileChangeTimes times = profiles.changeTimes(account.userId());
        return new AccountView(account.userId(), account.email(), account.fullName(), account.username(),
                avatars.displayUrl(account.avatarUrl()), account.status().dbValue(), account.cefrLevel(),
                account.timezone(), policy.nameChangeableAt(times.fullNameChangedAt(), now),
                policy.usernameChangeableAt(times.usernameChangedAt(), now));
    }

    private ProfileChangePolicy policy() {
        return new ProfileChangePolicy(settings.requiredInt(NAME_COOLDOWN_SETTING),
                settings.requiredInt(USERNAME_COOLDOWN_SETTING));
    }

    private UserAccount load(UUID userId) {
        return accounts.findById(userId).orElseThrow(() -> new NotFoundException("Account not found"));
    }

    private static void requireAvailable(String field, Instant changeableAt) {
        if (changeableAt != null) {
            throw new ConflictException("PROFILE_CHANGE_COOLDOWN", "This field cannot be changed yet",
                    Map.of("field", field, "changeableAt", changeableAt.toString()));
        }
    }

    private static ValidationFailedException invalid(String field, String message) {
        return new ValidationFailedException("VALIDATION_FAILED", "Request was rejected as invalid",
                List.of(Map.of("field", field, "message", message)));
    }
}
