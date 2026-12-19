package com.pela.gamification.application.port.out;

import com.pela.gamification.application.port.in.BadgeUseCase.BadgeView;
import com.pela.gamification.application.port.in.LeaderboardUseCase.FeaturedBadge;
import com.pela.gamification.application.port.in.MilestoneUseCase.Milestone;
import com.pela.gamification.domain.BadgeEvaluator.BadgeRule;
import com.pela.gamification.domain.StreakState;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Bảng của gamification: gamification_record, star_event, user_stats, streak, streak_day, badge, user_badge, milestone. */
public interface GamificationStorePort {

    /** Cột đếm của user_stats được phép tăng/ghi. */
    enum StatCounter { LESSONS_COMPLETED, DAILY_CHALLENGES_DONE, LISTENING_COMPLETED, WRITINGS_SUBMITTED,
        FINAL_TESTS_PASSED, FRIENDS_COUNT, WORDS_MASTERED }

    /** Ghi nhận (source, sourceId) lần đầu. @return false nếu đã có (gửi lại) */
    boolean claimRecord(String source, UUID sourceId, UUID itemId, UUID userId, int rating, int starsAdded,
            Instant completedAt);

    /** Learner đã có phiên khác (khác sourceId) của cùng Lesson / bài nghe chưa (ADR 0007: đếm bài khác nhau). */
    boolean completedBefore(UUID userId, String source, UUID itemId, UUID exceptSourceId);

    void insertStarEvent(UUID eventId, UUID userId, String source, UUID sourceId, int stars, Instant earnedAt,
            LocalDate localDate, LocalDate weekStart);

    /** Tăng counter (nếu khác null) thêm 1 và star_total thêm {@code stars}; tạo dòng nếu chưa có. */
    void incrementStats(UUID userId, StatCounter counter, int stars);

    void setStat(UUID userId, StatCounter counter, int value);

    /** Đọc user_stats (tên cột → giá trị) để xét huy hiệu. */
    Map<String, Integer> stats(UUID userId);

    /** Đọc và khoá dòng streak (tạo nếu chưa có). */
    StreakState lockStreak(UUID userId);

    StreakState findStreak(UUID userId);

    void saveStreak(UUID userId, StreakState state);

    void markStreakDay(UUID userId, LocalDate day, String kind);

    List<Map.Entry<LocalDate, String>> streakDays(UUID userId, LocalDate from, LocalDate toInclusive);

    List<BadgeRule> activeBadgeRules();

    Set<UUID> earnedBadgeIds(UUID userId);

    /** Thêm user_badge (bỏ qua nếu đã có). @return huy hiệu thực sự vừa thêm, kèm thông tin để tạo mốc */
    List<FeaturedBadge> awardBadges(UUID userId, Collection<UUID> badgeIds, Instant at);

    List<BadgeView> badgeViews(UUID userId, Map<String, Integer> metrics);

    void replaceDisplayed(UUID userId, Collection<UUID> badgeIds);

    Map<UUID, List<FeaturedBadge>> featuredBadges(Collection<UUID> userIds);

    void insertMilestone(UUID milestoneId, UUID userId, String kind, Map<String, Object> payload, Instant at);

    List<Milestone> pendingMilestones(UUID userId);

    void markMilestonesSeen(UUID userId, Collection<UUID> milestoneIds, Instant at);
}
