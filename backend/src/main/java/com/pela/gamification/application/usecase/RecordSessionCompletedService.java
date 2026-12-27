package com.pela.gamification.application.usecase;

import com.pela.gamification.application.port.in.RecordSessionCompletedUseCase;
import com.pela.gamification.application.port.out.GamificationStorePort;
import com.pela.gamification.application.port.out.GamificationStorePort.StatCounter;
import com.pela.gamification.domain.LeaderboardWeek;
import com.pela.gamification.domain.SessionSource;
import com.pela.gamification.domain.StreakPolicy;
import com.pela.gamification.domain.StreakState;
import com.pela.roadmap.application.port.in.AccumulateFinalTestUnlockStarsUseCase;
import com.pela.roadmap.application.port.in.AccumulateFinalTestUnlockStarsUseCase.UnlockStarSource;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class RecordSessionCompletedService implements RecordSessionCompletedUseCase {

    static final String STREAK_MILESTONES_SETTING = "streak.milestones";
    private static final int STREAK_LOOKBACK_DAYS = 3660;

    private final GamificationStorePort store;
    private final AccumulateFinalTestUnlockStarsUseCase unlock;
    private final BadgeAwarder badges;
    private final GamificationClock clock;
    private final SettingsPort settings;
    private final IdGeneratorPort ids;
    private final TransactionPort tx;
    private final BadgeNotifier notifier;

    public RecordSessionCompletedService(GamificationStorePort store, AccumulateFinalTestUnlockStarsUseCase unlock,
            BadgeAwarder badges, GamificationClock clock, SettingsPort settings, IdGeneratorPort ids,
            TransactionPort tx, BadgeNotifier notifier) {
        this.store = store;
        this.unlock = unlock;
        this.badges = badges;
        this.clock = clock;
        this.settings = settings;
        this.ids = ids;
        this.tx = tx;
        this.notifier = notifier;
    }

    @Override
    public Result record(Command c) {
        validate(c);
        SessionSource source = c.source();
        int starsAdded = source.replayable() ? c.starsAdded() : c.rating();
        Instant now = clock.now();
        Instant completedAt = c.completedAt() == null || c.completedAt().isAfter(now) ? now : c.completedAt();
        ZoneId zone = clock.learnerZone(c.userId());
        LocalDate day = LocalDate.ofInstant(completedAt, zone);
        LocalDate weekStart = LeaderboardWeek.containing(completedAt, clock.leaderboardZone()).start();

        Result result = tx.inTransaction(() -> {
            if (!store.claimRecord(source.code(), c.sourceId(), c.itemId(), c.userId(), c.rating(), starsAdded,
                    completedAt)) {
                StreakState s = store.findStreak(c.userId());
                return new Result(true, 0, StreakPolicy.currentAt(s, clock.today(zone)), List.of(),
                        List.of());
            }
            if (starsAdded > 0) {
                store.insertStarEvent(ids.newId(), c.userId(), source.code(), c.sourceId(), starsAdded, completedAt,
                        day, weekStart);
            }
            // Khoá dòng streak trước: các phiên của cùng learner chạy tuần tự (đếm bài khác nhau không bị đua)
            StreakState before = store.lockStreak(c.userId());
            // ADR 0007: Lesson / bài nghe chỉ tăng bộ đếm ở lần hoàn thành đầu tiên; nguồn khác mỗi phiên
            boolean countSession = !source.replayable()
                    || !store.completedBefore(c.userId(), source.code(), c.itemId(), c.sourceId());
            store.incrementStats(c.userId(), countSession ? counterOf(source) : null, starsAdded);

            StreakState after = c.countStreak() ? recordStreak(c.userId(), before, day) : before;
            streakMilestone(c.userId(), before, after, now);

            // BR-20 (ADR 0007): Listening chỉ phần tăng (BR-36); Daily/Weekly/Writing/Lesson đủ rating. Roadmap quyết
            // Topic nào được cộng (Lesson: chỉ Topic chứa Lesson khi Topic đó đang khoá)
            int unlockStars = source == SessionSource.LISTENING ? starsAdded : c.rating();
            List<UUID> unlocked = unlock.accumulate(c.userId(), UnlockStarSource.valueOf(source.name()), unlockStars,
                    source == SessionSource.LESSON ? c.itemId() : null);

            int today = StreakPolicy.currentAt(after, clock.today(zone));
            List<UUID> newBadges = badges.evaluate(c.userId(), today, now);
            return new Result(false, starsAdded, today, newBadges, unlocked);
        });
        tx.afterCommit(() -> notifier.earned(c.userId(), result.newBadgeIds()));
        return result;
    }

    private StreakState recordStreak(UUID userId, StreakState before, LocalDate day) {
        store.markStreakDay(userId, day, "active");
        StreakState after = StreakPolicy.recordActivity(before, day);
        if (before.lastActiveDate() != null && day.isBefore(before.lastActiveDate())) {
            // Bài offline đồng bộ sau một ngày đã ghi: dựng lại chuỗi theo ngày học thật (BR-11, UC-14)
            Map<LocalDate, String> days = new HashMap<>();
            store.streakDays(userId, before.lastActiveDate().minusDays(STREAK_LOOKBACK_DAYS), before.lastActiveDate())
                    .forEach(e -> days.put(e.getKey(), e.getValue()));
            after = StreakPolicy.recordLateActivity(before, days);
        }
        store.saveStreak(userId, after);
        return after;
    }

    private void streakMilestone(UUID userId, StreakState before, StreakState after, Instant at) {
        if (after.current() == before.current()) {
            return;
        }
        Integer[] marks = settings.json(STREAK_MILESTONES_SETTING, Integer[].class).orElse(new Integer[0]);
        if (Arrays.asList(marks).contains(after.current())) {
            store.insertMilestone(ids.newId(), userId, "streak", Map.of("days", after.current()), at);
        }
    }

    private static StatCounter counterOf(SessionSource source) {
        return switch (source) {
            case LESSON -> StatCounter.LESSONS_COMPLETED;
            case DAILY -> StatCounter.DAILY_CHALLENGES_DONE;
            case WEEKLY -> null;
            case LISTENING -> StatCounter.LISTENING_COMPLETED;
            case WRITING -> StatCounter.WRITINGS_SUBMITTED;
        };
    }

    private static void validate(Command c) {
        if (c == null || c.userId() == null || c.source() == null || c.sourceId() == null) {
            throw new ValidationFailedException("userId, source and sourceId are required");
        }
        int max = c.source().maxStars();
        if (c.rating() < 0 || c.rating() > max) {
            throw new ValidationFailedException("rating must be between 0 and " + max);
        }
        if (c.source().replayable() && (c.starsAdded() < 0 || c.starsAdded() > c.rating())) {
            throw new ValidationFailedException("starsAdded must be between 0 and rating");
        }
        if (c.source().replayable() && c.itemId() == null) {
            throw new ValidationFailedException("itemId (lessonId / clipId) is required for lesson and listening");
        }
    }
}
