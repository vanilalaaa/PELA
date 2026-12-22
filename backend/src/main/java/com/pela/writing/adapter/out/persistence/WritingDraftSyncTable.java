package com.pela.writing.adapter.out.persistence;

import com.pela.shared.adapter.out.persistence.JdbcSyncTable;
import com.pela.shared.application.port.out.SyncTablePort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

/** Nháp Writing trong GET /sync/pull; nháp đã nộp nằm trong deleted. */
@Configuration
public class WritingDraftSyncTable {

    @Bean
    SyncTablePort writingDraftTable(JdbcTemplate jdbc) {
        return new JdbcSyncTable("writingDraft", jdbc, """
                SELECT submission_id::text AS sync_id, grading_status = 'draft' AS sync_visible, sync_xid AS sync_changed,
                       prompt_source AS "promptSource", prompt_question_id AS "promptQuestionId",
                       rag_cache_id AS "ragCacheId", prompt_text AS "promptText", title, submitted_text AS text,
                       word_count AS "wordCount", created_at AS "createdAt",
                       COALESCE(updated_at, created_at) AS "updatedAt"
                FROM writing_submission WHERE user_id = :userId
                """);
    }
}
