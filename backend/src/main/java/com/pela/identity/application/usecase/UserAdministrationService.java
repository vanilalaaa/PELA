package com.pela.identity.application.usecase;

import com.pela.identity.application.port.in.AccountStatusGuardUseCase;
import com.pela.identity.application.port.in.UserAdministrationUseCase;
import com.pela.identity.application.port.out.SupabaseAuthPort;
import com.pela.identity.application.port.out.UserAdminPort;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.domain.CefrLevel;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.ForbiddenException;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.shared.domain.text.SearchText;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class UserAdministrationService implements UserAdministrationUseCase {

    private static final Logger log = LoggerFactory.getLogger(UserAdministrationService.class);
    static final String BULK_MAX = "admin.bulk_max_accounts";
    static final String GRACE_DAYS = "account.deletion_grace_days";
    static final int MAX_LIMIT = 100;
    static final int REASON_MAX = 255;
    /** Supabase không có "cấm vĩnh viễn": dùng 100 năm. */
    static final String PERMANENT_BAN = "876000h";
    static final Set<String> STATUSES = Set.of("unverified", "active", "suspended", "pending_deletion");

    private final UserAdminPort users;
    private final SupabaseAuthPort auth;
    private final AccountStatusGuardUseCase guard;
    private final AvatarLinks avatars;
    private final SettingsPort settings;
    private final ClockPort clock;

    public UserAdministrationService(UserAdminPort users, SupabaseAuthPort auth, AccountStatusGuardUseCase guard,
            AvatarLinks avatars, SettingsPort settings, ClockPort clock) {
        this.users = users;
        this.auth = auth;
        this.guard = guard;
        this.avatars = avatars;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public UserPage searchLearners(UserQuery q) {
        if (q.page() < 1) {
            throw invalid("page", "page must be >= 1");
        }
        if (q.limit() < 1 || q.limit() > MAX_LIMIT) {
            throw invalid("limit", "limit must be in 1.." + MAX_LIMIT);
        }
        if (q.status() != null && !STATUSES.contains(q.status())) {
            throw invalid("status", "Unknown status");
        }
        if (q.cefrLevel() != null && CefrLevel.parse(q.cefrLevel()).isEmpty()) {
            throw invalid("cefrLevel", "Unknown CEFR level");
        }
        String normalized = q.q() == null || q.q().isBlank() ? null : SearchText.normalize(q.q());
        List<UserRow> rows = users.searchLearners(q, normalized, (q.page() - 1) * q.limit()).stream()
                .map(this::signed).toList();
        return new UserPage(rows, q.page(), q.limit(), users.countLearners(q, normalized));
    }

    @Override
    public Optional<UserRow> find(UUID userId) {
        return users.findByIds(List.of(userId)).stream().findFirst().map(this::signed);
    }

    @Override
    public List<UserRow> admins(String query) {
        String normalized = query == null || query.isBlank() ? "" : SearchText.normalize(query);
        return users.admins(normalized).stream().map(this::signed).toList();
    }

    @Override
    public List<StatusChange> suspend(List<UUID> userIds, Instant until, String reason) {
        String r = reason == null ? "" : reason.trim();
        if (r.isEmpty() || r.length() > REASON_MAX) {
            throw invalid("reason", "reason must be 1-" + REASON_MAX + " characters");
        }
        Instant now = clock.now();
        if (until != null && !until.isAfter(now)) {
            throw invalid("durationDays", "Suspension must end in the future");
        }
        List<UserRow> targets = learners(userIds);
        for (UserRow t : targets) {
            if (!t.status().equals("active") && !t.status().equals("suspended")) {
                throw new ConflictException("INVALID_ACCOUNT_STATUS", "Only active or suspended accounts can be suspended",
                        Map.of("userId", t.userId(), "status", t.status()));
            }
        }
        List<UUID> ids = targets.stream().map(UserRow::userId).toList();
        users.suspend(ids, until, r);
        String ban = until == null ? PERMANENT_BAN : hours(now, until);
        List<StatusChange> out = new ArrayList<>();
        for (UserRow t : targets) {
            signOut(t.userId(), ban);
            out.add(new StatusChange(t.userId(), t.status(), "suspended", until, r, null));
        }
        return out;
    }

    @Override
    public List<StatusChange> unsuspend(List<UUID> userIds) {
        List<UserRow> targets = learners(userIds);
        for (UserRow t : targets) {
            if (!t.status().equals("suspended")) {
                throw new ConflictException("NOT_SUSPENDED", "Account is not suspended", Map.of("userId", t.userId()));
            }
        }
        users.unsuspend(targets.stream().map(UserRow::userId).toList());
        List<StatusChange> out = new ArrayList<>();
        for (UserRow t : targets) {
            guard.invalidate(t.userId());
            try {
                auth.setBan(t.userId(), "none");
            } catch (RuntimeException ex) {
                log.warn("Lifting Supabase ban failed: {}", ex.getClass().getSimpleName());
            }
            out.add(new StatusChange(t.userId(), "suspended", "active", null, null, null));
        }
        return out;
    }

    @Override
    public StatusChange deleteByAdmin(UUID userId) {
        UserRow t = learners(List.of(userId)).get(0);
        Instant now = clock.now();
        if (!users.markPendingDeletion(userId, now)) {
            throw new ConflictException("ACCOUNT_NOT_DELETABLE", "Account is already pending deletion", null);
        }
        signOut(userId, PERMANENT_BAN);
        return new StatusChange(userId, t.status(), "pending_deletion", null, null,
                now.plus(Duration.ofDays(settings.requiredInt(GRACE_DAYS))));
    }

    @Override
    public LearnerCounts learnerCounts(Instant from, Instant to, ZoneId zone) {
        var perDay = users.newLearnersPerDay(from, to, zone);
        long fresh = perDay.values().stream().mapToLong(Long::longValue).sum();
        return new LearnerCounts(users.totalLearners(), fresh, perDay, users.learnersByLevel());
    }

    /** Tất cả phải tồn tại và là learner; kiểm hết trước khi ghi để thao tác hàng loạt không đổi một nửa. */
    private List<UserRow> learners(List<UUID> userIds) {
        if (userIds == null || userIds.isEmpty()) {
            throw invalid("userIds", "userIds is required");
        }
        Set<UUID> unique = new LinkedHashSet<>(userIds);
        int max = settings.requiredInt(BULK_MAX);
        if (unique.size() > max) {
            throw invalid("userIds", "At most " + max + " accounts per request");
        }
        Map<UUID, UserRow> found = users.findByIds(unique).stream()
                .collect(Collectors.toMap(UserRow::userId, Function.identity()));
        List<UserRow> out = new ArrayList<>();
        for (UUID id : unique) {
            UserRow row = found.get(id);
            if (row == null) {
                throw new NotFoundException("USER_NOT_FOUND", "User not found", Map.of("userId", id));
            }
            if (!"learner".equals(row.role())) {
                throw new ForbiddenException("TARGET_IS_ADMIN", "Admin accounts cannot be changed", Map.of("userId", id));
            }
            out.add(row);
        }
        return out;
    }

    /** Bộ lọc trạng thái chặn ngay mọi request; cấm ở Supabase để refresh token không dùng được nữa. */
    private void signOut(UUID userId, String banDuration) {
        guard.invalidate(userId);
        try {
            auth.setBan(userId, banDuration);
        } catch (RuntimeException ex) {
            log.warn("Supabase ban failed: {}", ex.getClass().getSimpleName());
        }
    }

    private static String hours(Instant now, Instant until) {
        long h = Math.max(1, (Duration.between(now, until).toMinutes() + 59) / 60);
        return h + "h";
    }

    private UserRow signed(UserRow r) {
        return new UserRow(r.userId(), r.fullName(), r.email(), r.username(), avatars.displayUrl(r.avatarUrl()),
                r.role(), r.status(), r.cefrLevel(), r.createdAt(), r.suspendedUntil(), r.suspendReason(),
                r.deletionRequestedAt());
    }

    private static ValidationFailedException invalid(String field, String message) {
        return new ValidationFailedException("VALIDATION_FAILED", message,
                List.of(Map.of("field", field, "message", message)));
    }
}
