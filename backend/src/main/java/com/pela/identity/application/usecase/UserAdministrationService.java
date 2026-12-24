package com.pela.identity.application.usecase;

import com.pela.identity.application.port.in.AccountStatusGuardUseCase;
import com.pela.identity.application.port.in.UserAdministrationUseCase;
import com.pela.identity.application.port.out.AuthBanSyncPort;
import com.pela.identity.application.port.out.AuthBanSyncPort.PendingSync;
import com.pela.identity.application.port.out.SupabaseAuthException;
import com.pela.identity.application.port.out.SupabaseAuthPort;
import com.pela.identity.application.port.out.UserAdminPort;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.EmailPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.usecase.AdminInputs;
import com.pela.shared.domain.CefrLevel;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.ForbiddenException;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.PelaException;
import com.pela.shared.domain.text.SearchText;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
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
    static final int SYNC_BATCH = 50;
    static final long SYNC_MAX_BACKOFF_MINUTES = 60;
    /** Supabase không có "cấm vĩnh viễn": dùng 100 năm. */
    static final String PERMANENT_BAN = "876000h";
    static final Set<String> STATUSES = Set.of("active", "suspended", "pending_deletion");
    private static final DateTimeFormatter EMAIL_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final UserAdminPort users;
    private final SupabaseAuthPort auth;
    private final AuthBanSyncPort sync;
    private final AccountStatusGuardUseCase guard;
    private final AvatarLinks avatars;
    private final EmailPort email;
    private final SettingsPort settings;
    private final ClockPort clock;

    public UserAdministrationService(UserAdminPort users, SupabaseAuthPort auth, AuthBanSyncPort sync,
            AccountStatusGuardUseCase guard, AvatarLinks avatars, EmailPort email, SettingsPort settings,
            ClockPort clock) {
        this.users = users;
        this.auth = auth;
        this.sync = sync;
        this.guard = guard;
        this.avatars = avatars;
        this.email = email;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public UserPage searchLearners(UserQuery q) {
        if (q.page() < 1) {
            throw AdminInputs.invalid("page", "page must be >= 1");
        }
        if (q.limit() < 1 || q.limit() > MAX_LIMIT) {
            throw AdminInputs.invalid("limit", "limit must be in 1.." + MAX_LIMIT);
        }
        if (q.status() != null && !STATUSES.contains(q.status())) {
            throw AdminInputs.invalid("status", "Unknown status");
        }
        if (q.cefrLevel() != null && CefrLevel.parse(q.cefrLevel()).isEmpty()) {
            throw AdminInputs.invalid("cefrLevel", "Unknown CEFR level");
        }
        if (q.sortField() != null && !SORT_FIELDS.contains(q.sortField())) {
            throw AdminInputs.invalid("sort", "sort field must be one of " + SORT_FIELDS);
        }
        String normalized = q.q() == null || q.q().isBlank() ? null : SearchText.normalize(q.q());
        List<UserRow> rows = users.searchLearners(q, normalized, (q.page() - 1) * q.limit()).stream()
                .map(this::signed).toList();
        return new UserPage(rows, q.page(), q.limit(), users.countLearners(q, normalized));
    }

    @Override
    public Map<String, Long> learnerStatusCounts() {
        return users.learnerStatusCounts();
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
    public BulkResult suspend(List<UUID> userIds, Instant until, String reason) {
        String r = reason(reason);
        Instant now = clock.now();
        if (until != null && !until.isAfter(now)) {
            throw AdminInputs.invalid("days", "Suspension must end in the future");
        }
        Targets targets = targets(userIds);
        List<UserRow> eligible = new ArrayList<>();
        List<Skipped> skipped = new ArrayList<>(targets.skipped());
        for (UserRow t : targets.learners()) {
            switch (t.status()) {
                case "suspended" -> skipOrThrow(targets.strict(), skipped, t.userId(), "already_suspended",
                        () -> alreadySuspended(t));
                case "pending_deletion" -> skipOrThrow(targets.strict(), skipped, t.userId(), "pending_deletion",
                        () -> pendingDeletion(t));
                default -> eligible.add(t);
            }
        }
        if (eligible.isEmpty()) {
            return new BulkResult(List.of(), skipped);
        }
        users.suspend(eligible.stream().map(UserRow::userId).toList(), until, r);
        List<StatusChange> out = new ArrayList<>();
        for (UserRow t : eligible) {
            String authSync = signOut(t.userId(), until, now);
            notifySuspended(t, until, r);
            out.add(new StatusChange(t.userId(), t.status(), "suspended", until, r, null, authSync));
        }
        return new BulkResult(out, skipped);
    }

    @Override
    public BulkResult unsuspend(List<UUID> userIds) {
        Targets targets = targets(userIds);
        List<UserRow> eligible = new ArrayList<>();
        List<Skipped> skipped = new ArrayList<>(targets.skipped());
        for (UserRow t : targets.learners()) {
            if ("suspended".equals(t.status())) {
                eligible.add(t);
            } else {
                skipOrThrow(targets.strict(), skipped, t.userId(), "not_suspended",
                        () -> new ConflictException("NOT_SUSPENDED", "Account is not suspended",
                                Map.of("userId", t.userId())));
            }
        }
        if (eligible.isEmpty()) {
            return new BulkResult(List.of(), skipped);
        }
        users.unsuspend(eligible.stream().map(UserRow::userId).toList());
        List<StatusChange> out = new ArrayList<>();
        for (UserRow t : eligible) {
            guard.invalidate(t.userId());
            String authSync = applyBan(t.userId(), "unban", null, clock.now());
            out.add(new StatusChange(t.userId(), "suspended", "active", null, null, null, authSync));
        }
        return new BulkResult(out, skipped);
    }

    @Override
    public StatusChange suspendFromReport(UUID userId, Instant until, String reason) {
        String r = reason(reason);
        Instant now = clock.now();
        UserRow t = learner(userId);
        if ("pending_deletion".equals(t.status())) {
            throw pendingDeletion(t);
        }
        Instant effective = until;
        if ("suspended".equals(t.status())) {
            // ADR 0012: giữ thời hạn dài hơn, vĩnh viễn thắng
            effective = t.suspendedUntil() == null || until == null ? null
                    : (t.suspendedUntil().isAfter(until) ? t.suspendedUntil() : until);
        }
        users.suspend(List.of(userId), effective, r);
        String authSync = signOut(userId, effective, now);
        notifySuspended(t, effective, r);
        return new StatusChange(userId, t.status(), "suspended", effective, r, null, authSync);
    }

    @Override
    public StatusChange deleteByAdmin(UUID userId) {
        UserRow t = learner(userId);
        Instant now = clock.now();
        if (!users.markPendingDeletion(userId, now)) {
            throw pendingDeletion(t);
        }
        String authSync = signOut(userId, null, now);
        return new StatusChange(userId, t.status(), "pending_deletion", null, null,
                now.plus(Duration.ofDays(graceDays())), authSync);
    }

    @Override
    public LearnerCounts learnerCounts(Instant from, Instant to, ZoneId zone) {
        var perDay = users.newLearnersPerDay(from, to, zone);
        long fresh = perDay.values().stream().mapToLong(Long::longValue).sum();
        return new LearnerCounts(users.totalLearners(), fresh, perDay, users.learnersByLevel());
    }

    @Override
    public java.util.Map<java.time.LocalDate, Long> newLearnersPerDay(Instant from, Instant to, ZoneId zone) {
        return users.newLearnersPerDay(from, to, zone);
    }

    @Override
    public long learnersRegisteredBefore(Instant before) {
        return users.learnersRegisteredBefore(before);
    }

    @Override
    public long pendingAuthSync() {
        return sync.count();
    }

    @Override
    public int retryAuthSync() {
        Instant now = clock.now();
        int done = 0;
        for (PendingSync task : sync.due(now, SYNC_BATCH)) {
            String duration;
            if ("unban".equals(task.action())) {
                duration = "none";
            } else if (task.bannedUntil() != null && !task.bannedUntil().isAfter(now)) {
                sync.clear(task.userId()); // khoá đã hết hạn: job mở khoá lo phần gỡ cấm
                done++;
                continue;
            } else {
                duration = task.bannedUntil() == null ? PERMANENT_BAN : hours(now, task.bannedUntil());
            }
            try {
                setBan(task.userId(), duration);
                sync.clear(task.userId());
                done++;
            } catch (RuntimeException ex) {
                int attempts = task.attempts() + 1;
                long backoff = Math.min(SYNC_MAX_BACKOFF_MINUTES, 1L << Math.min(attempts, 6));
                sync.reschedule(task.userId(), attempts, now.plus(Duration.ofMinutes(backoff)));
                log.warn("Supabase ban sync retry failed: attempts={}, error={}", attempts,
                        ex.getClass().getSimpleName());
            }
        }
        return done;
    }

    private record Targets(boolean strict, List<UserRow> learners, List<Skipped> skipped) {
    }

    /** C10: id không tồn tại / là Admin vào skipped; đúng một id thì ném lỗi (404 / 403, C9). */
    private Targets targets(List<UUID> userIds) {
        if (userIds == null || userIds.isEmpty()) {
            throw AdminInputs.invalid("userIds", "userIds is required");
        }
        Set<UUID> unique = new LinkedHashSet<>(userIds);
        int max = settings.requiredInt(BULK_MAX);
        if (unique.size() > max) {
            throw AdminInputs.invalid("userIds", "At most " + max + " accounts per request");
        }
        boolean strict = unique.size() == 1;
        Map<UUID, UserRow> found = users.findByIds(unique).stream()
                .collect(Collectors.toMap(UserRow::userId, Function.identity()));
        List<UserRow> learners = new ArrayList<>();
        List<Skipped> skipped = new ArrayList<>();
        for (UUID id : unique) {
            UserRow row = found.get(id);
            if (row == null) {
                skipOrThrow(strict, skipped, id, "not_found", () -> notFound(id));
            } else if (!"learner".equals(row.role())) {
                skipOrThrow(strict, skipped, id, "target_is_admin", () -> targetIsAdmin(id));
            } else {
                learners.add(signed(row));
            }
        }
        return new Targets(strict, learners, skipped);
    }

    private UserRow learner(UUID userId) {
        UserRow row = users.findByIds(List.of(userId)).stream().findFirst().orElseThrow(() -> notFound(userId));
        if (!"learner".equals(row.role())) {
            throw targetIsAdmin(userId);
        }
        return signed(row);
    }

    private static void skipOrThrow(boolean strict, List<Skipped> skipped, UUID id, String reason,
            java.util.function.Supplier<PelaException> error) {
        if (strict) {
            throw error.get();
        }
        skipped.add(new Skipped(id, reason));
    }

    private static NotFoundException notFound(UUID id) {
        return new NotFoundException("USER_NOT_FOUND", "User not found", Map.of("userId", id));
    }

    private static ForbiddenException targetIsAdmin(UUID id) {
        return new ForbiddenException("TARGET_IS_ADMIN", "Admin accounts cannot be changed", Map.of("userId", id));
    }

    private static ConflictException alreadySuspended(UserRow t) {
        Map<String, Object> details = new HashMap<>();
        details.put("userId", t.userId());
        details.put("suspendedUntil", t.suspendedUntil());
        return new ConflictException("ACCOUNT_ALREADY_SUSPENDED", "Account is already suspended", details);
    }

    private static ConflictException pendingDeletion(UserRow t) {
        Map<String, Object> details = new HashMap<>();
        details.put("userId", t.userId());
        details.put("deletionScheduledAt", t.deletionScheduledAt());
        return new ConflictException("ACCOUNT_PENDING_DELETION", "Account is pending deletion", details);
    }

    private static String reason(String reason) {
        String r = reason == null ? "" : reason.trim();
        if (r.isEmpty() || r.length() > REASON_MAX) {
            throw AdminInputs.invalid("reason", "reason must be 1-" + REASON_MAX + " characters");
        }
        return r;
    }

    /** Bộ lọc trạng thái chặn ngay mọi request; cấm ở Supabase để refresh token không dùng được nữa. */
    private String signOut(UUID userId, Instant until, Instant now) {
        guard.invalidate(userId);
        return applyBan(userId, "ban", until, now);
    }

    /** K21: lỗi Supabase không làm hỏng thao tác chính; ghi tác vụ chờ đồng bộ để job thử lại. */
    private String applyBan(UUID userId, String action, Instant until, Instant now) {
        String duration = "unban".equals(action) ? "none" : (until == null ? PERMANENT_BAN : hours(now, until));
        try {
            setBan(userId, duration);
            sync.clear(userId);
            return "done";
        } catch (RuntimeException ex) {
            log.warn("Supabase {} failed, queued for retry: {}", action, ex.getClass().getSimpleName());
            sync.markPending(userId, action, until, now.plus(Duration.ofMinutes(1)));
            return "pending";
        }
    }

    /**
     * Tài khoản không có trong Supabase Auth (vd learner seed tạo bằng SQL) thì không có phiên nào để cấm hay gỡ cấm:
     * coi như đã đồng bộ, không để kẹt trong hàng đợi (API-85). Bộ lọc trạng thái của backend vẫn chặn theo bảng users.
     */
    private void setBan(UUID userId, String duration) {
        try {
            auth.setBan(userId, duration);
        } catch (SupabaseAuthException ex) {
            if (ex.reason() != SupabaseAuthException.Reason.USER_NOT_FOUND) {
                throw ex;
            }
            log.info("Supabase ban sync skipped: account does not exist in Supabase Auth");
        }
    }

    /** C11: email báo khoá, gửi ở nền: khoá hàng loạt không phải chờ SMTP, lỗi gửi không làm hỏng thao tác. */
    private void notifySuspended(UserRow t, Instant until, String reason) {
        if (t.email() == null) {
            return;
        }
        String template = until == null ? "account-suspended-permanent" : "account-suspended-temporary";
        email.sendLater(t.email(), template,
                Map.of("email", t.email(), "reason", reason, "period_label", periodLabel(until)));
    }

    /** "7 ngày, đến 01/01/2027" (ngày theo múi giờ hệ thống, làm tròn lên) hoặc "Vĩnh viễn". */
    private String periodLabel(Instant until) {
        if (until == null) {
            return "Vĩnh viễn";
        }
        long days = Math.max(1, (Duration.between(clock.now(), until).toMinutes() + 1439) / 1440);
        return days + " ngày, đến " + EMAIL_DATE.format(until.atZone(AdminInputs.zone(settings)));
    }

    private static String hours(Instant now, Instant until) {
        long h = Math.max(1, (Duration.between(now, until).toMinutes() + 59) / 60);
        return h + "h";
    }

    @Override
    public int deletionGraceDays() {
        return graceDays();
    }

    private int graceDays() {
        return settings.requiredInt(GRACE_DAYS);
    }

    private UserRow signed(UserRow r) {
        Instant scheduled = "pending_deletion".equals(r.status()) && r.deletionRequestedAt() != null
                ? r.deletionRequestedAt().plus(Duration.ofDays(graceDays())) : null;
        return new UserRow(r.userId(), r.fullName(), r.email(), r.username(), avatars.displayUrl(r.avatarUrl()),
                r.role(), r.status(), r.cefrLevel(), r.createdAt(), r.suspendedUntil(), r.suspendReason(),
                r.deletionRequestedAt(), scheduled);
    }
}
