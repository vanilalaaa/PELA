package com.pela.gamification.adapter.out.persistence;

import com.pela.shared.adapter.out.persistence.JdbcSyncTable;
import com.pela.shared.application.port.out.SyncTablePort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

/** streak và user_stats trong GET /sync/pull; mỗi bảng một dòng của learner. */
@Configuration
public class GamificationSyncTables {

    @Bean
    SyncTablePort streakSyncTable(JdbcTemplate jdbc) {
        return new JdbcSyncTable("streak", jdbc, """
                SELECT user_id::text AS sync_id, true AS sync_visible, sync_xid AS sync_changed,
                       current_streak AS "currentStreak", longest_streak AS "longestStreak",
                       restores_used AS "restoresUsed", restores_month AS "restoresMonth",
                       broken_streak AS "brokenStreak", broken_on AS "brokenOn", last_active_date AS "lastActiveDate"
                FROM streak WHERE user_id = :userId
                """);
    }

    @Bean
    SyncTablePort userStatsSyncTable(JdbcTemplate jdbc) {
        return new JdbcSyncTable("userStats", jdbc, """
                SELECT user_id::text AS sync_id, true AS sync_visible, sync_xid AS sync_changed,
                       lessons_completed AS "lessonsCompleted", words_mastered AS "wordsMastered",
                       final_tests_passed AS "finalTestsPassed", writings_submitted AS "writingsSubmitted",
                       listening_completed AS "listeningCompleted", daily_challenges_done AS "dailyChallengesDone",
                       friends_count AS "friendsCount", star_total AS "starTotal", updated_at AS "updatedAt"
                FROM user_stats WHERE user_id = :userId
                """);
    }
}
