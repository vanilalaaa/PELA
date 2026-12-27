package com.pela.admin.application.usecase;

import com.pela.admin.application.port.in.AdminActivityLogUseCase;
import com.pela.admin.application.port.in.AdminUserManagementUseCase;
import com.pela.gamification.application.port.in.LearnerStatsUseCase;
import com.pela.gamification.application.port.in.LearnerStatsUseCase.ActivityItem;
import com.pela.identity.application.port.in.AccountUseCase;
import com.pela.identity.application.port.in.UserAdministrationUseCase;
import com.pela.identity.application.port.in.UserAdministrationUseCase.BulkResult;
import com.pela.identity.application.port.in.UserAdministrationUseCase.StatusChange;
import com.pela.identity.application.port.in.UserAdministrationUseCase.UserQuery;
import com.pela.identity.application.port.in.UserAdministrationUseCase.UserRow;
import com.pela.listening.application.port.in.ListeningSessionTitlesUseCase;
import com.pela.roadmap.application.port.in.LearnerActivityUseCase;
import com.pela.shared.application.port.out.AdminAuditPort;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.application.usecase.AdminInputs;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.social.application.port.in.UserReportAdminUseCase;
import com.pela.writing.application.port.in.WritingSubmissionTitlesUseCase;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import org.springframework.stereotype.Service;

@Service
public class AdminUserManagementService implements AdminUserManagementUseCase {

    static final String MAX_DAYS = "admin.suspend_max_days";
    static final int REPORT_HISTORY = 10;
    static final int RECENT_ACTIVITY = 20;
    static final int RECENT_ACTIONS = 20;

    private final UserAdministrationUseCase users;
    private final AccountUseCase accounts;
    private final LearnerStatsUseCase stats;
    private final UserReportAdminUseCase reports;
    private final LearnerActivityUseCase roadmap;
    private final ListeningSessionTitlesUseCase listening;
    private final WritingSubmissionTitlesUseCase writing;
    private final AdminActivityLogUseCase activity;
    private final AdminAuditPort audit;
    private final TransactionPort tx;
    private final SettingsPort settings;
    private final ClockPort clock;

    public AdminUserManagementService(UserAdministrationUseCase users, AccountUseCase accounts,
            LearnerStatsUseCase stats, UserReportAdminUseCase reports, LearnerActivityUseCase roadmap,
            ListeningSessionTitlesUseCase listening, WritingSubmissionTitlesUseCase writing,
            AdminActivityLogUseCase activity, AdminAuditPort audit, TransactionPort tx, SettingsPort settings, ClockPort clock) {
        this.users = users;
        this.accounts = accounts;
        this.stats = stats;
        this.reports = reports;
        this.roadmap = roadmap;
        this.listening = listening;
        this.writing = writing;
        this.activity = activity;
        this.audit = audit;
        this.tx = tx;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public LearnerPage learners(LearnerQuery q) {
        var range = AdminInputs.dateRange(q.from(), q.to(), AdminInputs.zone(settings));
        var sort = AdminInputs.sort(q.sort(), java.util.Set.copyOf(UserAdministrationUseCase.SORT_FIELDS),
                new AdminInputs.Sort(null, false));
        var page = users.searchLearners(new UserQuery(q.q(), q.status(), q.cefrLevel(), range.fromInclusive(),
                range.toExclusive(), sort.field(), sort.ascending(), q.page(), q.limit()));
        Map<UUID, Integer> lessons = stats.lessonsCompleted(page.items().stream().map(UserRow::userId).toList());
        return new LearnerPage(page.items().stream()
                .map(u -> new LearnerRow(u, lessons.getOrDefault(u.userId(), 0))).toList(), page.page(),
                page.limit(), page.total(), q.includeCounts() ? users.learnerStatusCounts() : null,
                users.deletionGraceDays());
    }

    @Override
    public LearnerDetail learner(UUID userId) {
        UserRow u = users.find(userId).filter(r -> "learner".equals(r.role()))
                .orElseThrow(() -> new NotFoundException("USER_NOT_FOUND", "User not found", null));
        var s = stats.stats(userId);
        var rank = stats.allTimeRank(userId);
        return new LearnerDetail(u, s.starTotal(), rank.isPresent() ? rank.getAsInt() : null, s.currentStreak(),
                s.lessonsCompleted(), s.wordsMastered(), s.finalTestsPassed(),
                reports.aboutUser(userId, REPORT_HISTORY), reports.byUser(userId, REPORT_HISTORY),
                recentActivity(userId), users.deletionGraceDays());
    }

    /** API-76: các lần được cộng Star kèm tên nội dung, trộn với các lượt Final Test đã nộp. */
    private List<Activity> recentActivity(UUID userId) {
        List<ActivityItem> events = stats.recentActivity(userId, RECENT_ACTIVITY);
        var lessons = roadmap.lessons(refs(events, "lesson"));
        var clips = listening.titles(refs(events, "listening"));
        var prompts = writing.titles(refs(events, "writing"));
        Stream<Activity> earned = events.stream().map(e -> {
            var lesson = "lesson".equals(e.source()) ? lessons.get(e.refId()) : null;
            String title = switch (e.source()) {
                case "lesson" -> lesson == null ? null : lesson.topicName();
                case "listening" -> clips.get(e.refId());
                case "writing" -> prompts.get(e.refId());
                default -> null;
            };
            return new Activity(e.source(), e.refId(), title, lesson == null ? null : lesson.lessonOrder(), null,
                    e.stars(), e.occurredAt());
        });
        Stream<Activity> tests = roadmap.recentFinalTests(userId, RECENT_ACTIVITY).stream().map(t ->
                new Activity("final_test", t.attemptId(), t.topicName(), null, t.passed(), 0, t.submittedAt()));
        return Stream.concat(earned, tests).sorted(Comparator.comparing(Activity::occurredAt).reversed())
                .limit(RECENT_ACTIVITY).toList();
    }

    private static List<UUID> refs(List<ActivityItem> events, String source) {
        return events.stream().filter(e -> source.equals(e.source()) && e.refId() != null).map(ActivityItem::refId)
                .distinct().toList();
    }

    @Override
    public BulkResult suspend(UUID adminId, List<UUID> userIds, Integer days, String reason) {
        int max = settings.requiredInt(MAX_DAYS);
        if (days != null && (days < 1 || days > max)) {
            throw AdminInputs.invalid("days", "days must be in 1.." + max + " or null for a permanent suspension");
        }
        Instant until = days == null ? null : clock.now().plus(Duration.ofDays(days));
        return tx.inTransaction(() -> {
            BulkResult result = users.suspend(userIds, until, reason);
            result.succeeded().forEach(c -> audit.record(adminId, "user.suspend", "user", c.userId().toString(),
                    change(c)));
            return result;
        });
    }

    @Override
    public BulkResult unsuspend(UUID adminId, List<UUID> userIds) {
        return tx.inTransaction(() -> {
            BulkResult result = users.unsuspend(userIds);
            result.succeeded().forEach(c -> audit.record(adminId, "user.unsuspend", "user", c.userId().toString(),
                    change(c)));
            return result;
        });
    }

    @Override
    public StatusChange delete(UUID adminId, UUID userId) {
        return tx.inTransaction(() -> {
            StatusChange c = users.deleteByAdmin(userId);
            audit.record(adminId, "user.delete", "user", userId.toString(), change(c));
            return c;
        });
    }

    @Override
    public List<UserRow> admins(String query) {
        return users.admins(query);
    }

    @Override
    public AdminDetail admin(UUID adminId) {
        UserRow a = users.find(adminId).filter(r -> "admin".equals(r.role()))
                .orElseThrow(() -> new NotFoundException("ADMIN_NOT_FOUND", "Admin not found", null));
        return new AdminDetail(a, activity.list(adminId, null, null, null, 1, RECENT_ACTIONS).items());
    }

    @Override
    public UserRow updateMe(UUID adminId, String fullName) {
        if (fullName == null) {
            throw AdminInputs.invalid("fullName", "fullName is required");
        }
        String before = users.find(adminId).map(UserRow::fullName).orElse(null);
        return tx.inTransaction(() -> {
            var view = accounts.updateProfile(adminId, fullName, null);
            if (before == null || !before.equals(view.fullName())) {
                audit.record(adminId, "admin.update_profile", "user", adminId.toString(),
                        Map.of("before", Map.of("fullName", String.valueOf(before)),
                                "after", Map.of("fullName", view.fullName())));
            }
            return users.find(adminId).orElseThrow();
        });
    }

    private static Map<String, Object> change(StatusChange c) {
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("status", c.after());
        if (c.suspendedUntil() != null) {
            after.put("suspendedUntil", c.suspendedUntil().toString());
        }
        if (c.reason() != null) {
            after.put("reason", c.reason());
        }
        if (c.deletionScheduledAt() != null) {
            after.put("deletionScheduledAt", c.deletionScheduledAt().toString());
        }
        return Map.of("before", Map.of("status", c.before()), "after", after);
    }
}
