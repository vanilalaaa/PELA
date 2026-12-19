package com.pela.roadmap.adapter.out.persistence;

import com.pela.shared.adapter.out.persistence.JdbcSyncTable;
import com.pela.shared.application.port.out.SyncTablePort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

/** Bảng của roadmap trong GET /sync/pull: nội dung đã phát hành của cấp hiện tại và tiến độ của learner. */
@Configuration
public class RoadmapSyncTables {

    /** Kho chung của cấp (gồm từ nằm trong Lesson của cấp) và mọi từ có thẻ ôn, kể cả từ riêng của chính learner. */
    @Bean
    SyncTablePort vocabularySyncTable(JdbcTemplate jdbc) {
        return new JdbcSyncTable("vocabulary", jdbc, """
                SELECT v.vocab_id::text AS sync_id,
                       COALESCE((v.source = 'curated' AND (v.cefr_level = :level OR lw.vocab_id IS NOT NULL))
                                OR v.vocab_id = ANY (CAST(:cards AS uuid[])), false) AS sync_visible,
                       GREATEST(v.sync_xid, lw.changed,
                                CASE WHEN v.vocab_id = ANY (CAST(:changedCards AS uuid[]))
                                     THEN CAST(CAST(:since AS text) AS xid8) END) AS sync_changed,
                       v.word, v.meaning, v.part_of_speech AS "partOfSpeech", v.ipa,
                       v.example_sentence AS "exampleSentence", v.example_meaning AS "exampleMeaning",
                       v.audio_url AS "audioUrl", v.image_url AS "imageUrl", v.topic, v.cefr_level AS "cefrLevel",
                       v.source
                FROM vocabulary v
                LEFT JOIN (SELECT lv.vocab_id, max(GREATEST(lv.sync_xid, l.sync_xid, t.sync_xid)) AS changed
                           FROM lesson_vocab lv JOIN lesson l ON l.lesson_id = lv.lesson_id
                           JOIN topic t ON t.topic_id = l.topic_id
                           WHERE l.status = 'published' AND t.status = 'published' AND t.cefr_level = :level
                           GROUP BY lv.vocab_id) lw ON lw.vocab_id = v.vocab_id
                WHERE v.owner_user_id IS NULL OR v.owner_user_id = :userId
                """);
    }

    @Bean
    SyncTablePort topicSyncTable(JdbcTemplate jdbc) {
        return new JdbcSyncTable("topic", jdbc, """
                SELECT topic_id::text AS sync_id, status = 'published' AND cefr_level = :level AS sync_visible,
                       sync_xid AS sync_changed, cefr_level AS "cefrLevel", name, order_index AS "orderIndex",
                       created_at AS "createdAt", updated_at AS "updatedAt"
                FROM topic
                """);
    }

    @Bean
    SyncTablePort lessonSyncTable(JdbcTemplate jdbc) {
        return new JdbcSyncTable("lesson", jdbc, """
                SELECT l.lesson_id::text AS sync_id,
                       l.status = 'published' AND t.status = 'published' AND t.cefr_level = :level AS sync_visible,
                       GREATEST(l.sync_xid, t.sync_xid) AS sync_changed, l.topic_id AS "topicId",
                       l.order_index AS "orderIndex", l.new_word_count AS "newWordCount"
                FROM lesson l JOIN topic t ON t.topic_id = l.topic_id
                """);
    }

    @Bean
    SyncTablePort lessonVocabSyncTable(JdbcTemplate jdbc) {
        return new JdbcSyncTable("lessonVocab", jdbc, """
                SELECT lv.lesson_id || ':' || lv.vocab_id AS sync_id,
                       l.status = 'published' AND t.status = 'published' AND t.cefr_level = :level AS sync_visible,
                       GREATEST(lv.sync_xid, l.sync_xid, t.sync_xid) AS sync_changed, lv.lesson_id AS "lessonId",
                       lv.vocab_id AS "vocabId", lv.is_new_word AS "isNewWord"
                FROM lesson_vocab lv JOIN lesson l ON l.lesson_id = lv.lesson_id JOIN topic t ON t.topic_id = l.topic_id
                """);
    }

    @Bean
    SyncTablePort lessonProgressSyncTable(JdbcTemplate jdbc) {
        return new JdbcSyncTable("lessonProgress", jdbc, """
                SELECT progress_id::text AS sync_id, true AS sync_visible, sync_xid AS sync_changed,
                       lesson_id AS "lessonId", status, stars_earned AS "starsEarned", correct_count AS "correctCount",
                       total_count AS "totalCount", resume_state AS "resumeState", completed_at AS "completedAt"
                FROM lesson_progress WHERE user_id = :userId
                """);
    }

    @Bean
    SyncTablePort topicProgressSyncTable(JdbcTemplate jdbc) {
        return new JdbcSyncTable("topicProgress", jdbc, """
                SELECT topic_id::text AS sync_id, true AS sync_visible, sync_xid AS sync_changed, status,
                       stars_earned_since_lock AS "starsEarnedSinceLock", unlock_cycle AS "unlockCycle",
                       locked_at AS "lockedAt", unlocked_at AS "unlockedAt", completed_at AS "completedAt"
                FROM topic_progress WHERE user_id = :userId
                """);
    }
}
