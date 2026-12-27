package com.pela.identity.application.usecase;

import com.pela.identity.application.port.in.AccountUseCase;
import com.pela.identity.application.port.out.AccountProfilePort;
import com.pela.identity.application.port.out.AccountProfilePort.ProfileChangeTimes;
import com.pela.identity.application.port.out.ImageResizePort;
import com.pela.identity.domain.AvatarFormat;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.application.port.out.StoragePort;
import com.pela.shared.domain.exception.ServiceUnavailableException;
import com.pela.identity.application.port.out.UserAccountPort;
import com.pela.identity.domain.ProfileChangePolicy;
import com.pela.identity.domain.UserAccount;
import com.pela.identity.domain.Username;
import com.pela.identity.domain.UsernameRules;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/** UC-04: xem tài khoản, đổi tên hiển thị và username theo thời gian chờ BR-32, đổi ảnh đại diện. */
@Service
public class AccountService implements AccountUseCase {

    static final String NAME_COOLDOWN_SETTING = "profile.name_cooldown_days";
    static final String USERNAME_COOLDOWN_SETTING = "profile.username_cooldown_days";
    static final String USERNAME_PATTERN_SETTING = "profile.username_pattern";
    static final String USERNAME_MIN_SETTING = "profile.username_min_length";
    static final String USERNAME_MAX_SETTING = "profile.username_max_length";
    static final String DELETION_GRACE_SETTING = "account.deletion_grace_days";
    static final int FULL_NAME_MAX = 100;
    static final String AVATAR_MAX_BYTES_SETTING = "profile.avatar_max_bytes";
    static final String AVATAR_MAX_PX_SETTING = "profile.avatar_max_px";

    private static final Logger log = LoggerFactory.getLogger(AccountService.class);

    private final UserAccountPort accounts;
    private final AccountProfilePort profiles;
    private final AvatarLinks avatars;
    private final SettingsPort settings;
    private final ClockPort clock;
    private final ImageResizePort images;
    private final StoragePort storage;
    private final IdGeneratorPort ids;
    private final ReauthGate gate;
    private volatile CachedUsernameRules usernameRules;

    AccountService(UserAccountPort accounts, AccountProfilePort profiles, AvatarLinks avatars, SettingsPort settings,
            ClockPort clock, ImageResizePort images, StoragePort storage, IdGeneratorPort ids, ReauthGate gate) {
        this.gate = gate;
        this.images = images;
        this.storage = storage;
        this.ids = ids;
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
        ProfileChangePolicy policy = policy().forRole(account.role());
        ProfileChangeTimes times = profiles.changeTimes(userId);

        String fullName = rawFullName == null ? null : rawFullName.trim();
        boolean nameChanged = fullName != null && !fullName.equals(account.fullName());
        String username = rawUsername == null ? null : Username.normalize(rawUsername);
        boolean usernameChanged = username != null && !username.equals(account.username());

        if (nameChanged && (fullName.isEmpty() || fullName.length() > FULL_NAME_MAX)) {
            throw invalid("fullName", "must be 1-" + FULL_NAME_MAX + " characters");
        }
        if (usernameChanged) {
            UsernameRules rules = usernameRules();
            if (!rules.accepts(username)) {
                throw invalid("username", "must be " + rules.minLength() + "-" + rules.maxLength()
                        + " characters matching " + rules.pattern());
            }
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

    @Override
    public ProfileRules profileRules(UUID userId) {
        ProfileChangePolicy policy = policy().forRole(load(userId).role());
        UsernameRules username = usernameRules();
        return new ProfileRules(policy.nameCooldownDays(), policy.usernameCooldownDays(),
                new UsernameRule(username.pattern(), username.minLength(), username.maxLength()),
                new AvatarRule(settings.requiredInt(AVATAR_MAX_BYTES_SETTING),
                        Arrays.stream(AvatarFormat.values()).map(AvatarFormat::contentType).toList()),
                settings.requiredInt(DELETION_GRACE_SETTING));
    }

    /** Quy tắc đã dựng cho bộ giá trị thô {@code raw}; đổi setting thì dựng lại. */
    private record CachedUsernameRules(List<String> raw, UsernameRules rules) {
    }

    /** Cấu hình sai không được làm hỏng request: ghi cảnh báo một lần cho mỗi bộ giá trị rồi dùng mặc định. */
    private UsernameRules usernameRules() {
        List<String> raw = Stream.of(USERNAME_PATTERN_SETTING, USERNAME_MIN_SETTING, USERNAME_MAX_SETTING)
                .map(key -> settings.rawJson(key).orElse("")).toList();
        CachedUsernameRules cached = usernameRules;
        if (cached == null || !cached.raw().equals(raw)) {
            cached = new CachedUsernameRules(raw, buildUsernameRules());
            usernameRules = cached;
        }
        return cached.rules();
    }

    private UsernameRules buildUsernameRules() {
        try {
            return UsernameRules.of(settings.requiredString(USERNAME_PATTERN_SETTING),
                    settings.requiredInt(USERNAME_MIN_SETTING), settings.requiredInt(USERNAME_MAX_SETTING));
        } catch (IllegalArgumentException | IllegalStateException e) {
            log.warn("Invalid username settings (profile.username_*), using the default rules: {}", e.getMessage());
            return UsernameRules.DEFAULT;
        }
    }

    @Override
    public AccountView uploadAvatar(UUID userId, byte[] content) {
        load(userId);
        int maxBytes = settings.requiredInt(AVATAR_MAX_BYTES_SETTING);
        if (content == null || content.length == 0) {
            throw invalid("file", "is required");
        }
        if (content.length > maxBytes) {
            throw new ValidationFailedException("AVATAR_TOO_LARGE", "Avatar is too large",
                    Map.of("maxBytes", maxBytes));
        }
        AvatarFormat format = AvatarFormat.detect(content).orElseThrow(AccountService::unsupportedAvatar);
        byte[] resized;
        try {
            resized = images.fitWithin(content, format, settings.requiredInt(AVATAR_MAX_PX_SETTING));
        } catch (ImageResizePort.InvalidImageException ex) {
            throw unsupportedAvatar();
        }
        String path = userId + "/" + ids.newId() + "." + format.extension();
        try {
            storage.upload(StoragePort.AVATARS_BUCKET, path, resized, format.contentType());
        } catch (StoragePort.StorageException ex) {
            throw new ServiceUnavailableException("STORAGE_UNAVAILABLE", "File storage is unavailable", null);
        }
        String previous = profiles.replaceAvatar(userId, path);
        if (previous != null && !AvatarLinks.isExternal(previous) && !previous.equals(path)) {
            try {
                storage.delete(StoragePort.AVATARS_BUCKET, previous);
            } catch (StoragePort.StorageException ignored) {
                // Ảnh cũ mồ côi không ảnh hưởng người dùng
            }
        }
        return view(load(userId), clock.now());
    }

    private static ValidationFailedException unsupportedAvatar() {
        return new ValidationFailedException("AVATAR_UNSUPPORTED_TYPE", "Avatar must be a JPG or PNG image", null);
    }

    private AccountView view(UserAccount account, Instant now) {
        ProfileChangePolicy policy = policy().forRole(account.role());
        ProfileChangeTimes times = profiles.changeTimes(account.userId());
        return new AccountView(account.userId(), account.email(), account.fullName(), account.username(),
                avatars.displayUrl(account.avatarUrl()), account.status().dbValue(), account.cefrLevel(),
                account.timezone(), policy.nameChangeableAt(times.fullNameChangedAt(), now),
                policy.usernameChangeableAt(times.usernameChangedAt(), now), gate.hasPassword(account.userId()));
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
            throw new ConflictException("COOLDOWN_ACTIVE", "This field cannot be changed yet",
                    Map.of("field", field, "nextChangeAt", changeableAt.toString()));
        }
    }

    private static ValidationFailedException invalid(String field, String message) {
        return new ValidationFailedException("VALIDATION_FAILED", "Request was rejected as invalid",
                List.of(Map.of("field", field, "message", message)));
    }
}
