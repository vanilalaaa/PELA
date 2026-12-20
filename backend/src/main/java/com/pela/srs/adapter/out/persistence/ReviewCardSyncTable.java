package com.pela.srs.adapter.out.persistence;

import com.pela.shared.adapter.out.persistence.JdbcSyncTable;
import com.pela.shared.application.port.out.SyncTablePort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

/** review_card trong GET /sync/pull: đủ trường để chạy SM2.DueList trên máy. */
@Configuration
public class ReviewCardSyncTable {

    @Bean
    SyncTablePort reviewCardTable(JdbcTemplate jdbc) {
        return new JdbcSyncTable("reviewCard", jdbc, """
                SELECT card_id::text AS sync_id, true AS sync_visible, sync_xid AS sync_changed, vocab_id AS "vocabId",
                       easiness_factor AS "easinessFactor", interval_days AS "intervalDays",
                       repetition_count AS "repetitionCount", error_count AS "errorCount",
                       next_review_date AS "nextReviewDate", last_reviewed_at AS "lastReviewedAt", status,
                       consecutive_incorrect_count AS "consecutiveIncorrectCount",
                       needs_reinforcement AS "needsReinforcement", origin, in_pool AS "inPool",
                       created_at AS "createdAt", updated_at AS "updatedAt"
                FROM review_card WHERE user_id = :userId
                """);
    }
}
