package com.pela.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pela.support.PostgresIntegrationTest;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.flywaydb.core.api.MigrationState;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/** Migrate sạch stub → V1 → … → V5 (không có seed dev). Test ghi dữ liệu đều rollback. */
class FlywayMigrationIT extends PostgresIntegrationTest {

    @Autowired
    Flyway flyway;

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void allMigrationsAppliedSuccessfully() {
        MigrationInfo[] all = flyway.info().all();

        assertThat(flyway.info().pending()).isEmpty();
        assertThat(all)
                .extracting(MigrationInfo::getState)
                .containsOnly(MigrationState.SUCCESS);
        assertThat(Arrays.stream(all).map(m -> m.getVersion().getVersion()))
                .containsExactly("0.1", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23", "24", "25", "26", "27", "28", "29", "30", "31", "32", "33", "34", "35", "36", "37", "38", "39", "40");
    }

    /** Supabase mở schema public qua PostgREST: bảng không bật RLS thì anon key đọc/ghi được. */
    @Test
    void everyPublicTableHasRowLevelSecurity() {
        assertThat(jdbc.queryForList("""
                SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
                  AND c.relname NOT LIKE 'flyway%'
                """, String.class)).isEmpty();
    }

    /** Realtime chỉ báo mốc tính lại: người đăng nhập đọc được, không ghi được; anon không đọc được. */
    @Test
    @Transactional
    void v34PublishesLeaderboardRefreshReadOnly() {
        assertThat(jdbc.queryForList("SELECT tablename FROM pg_publication_tables WHERE pubname = 'supabase_realtime'",
                String.class)).containsExactly("leaderboard_refresh");
        assertThat(columns("leaderboard_refresh")).containsExactlyInAnyOrder("period_start", "computed_at");
        assertThat(jdbc.queryForObject("SELECT has_table_privilege('authenticated', 'leaderboard_refresh', 'SELECT')",
                Boolean.class)).isTrue();
        assertThat(jdbc.queryForObject("SELECT has_table_privilege('authenticated', 'leaderboard_refresh', "
                + "'INSERT, UPDATE, DELETE')", Boolean.class)).isFalse();
        assertThat(jdbc.queryForObject("SELECT has_table_privilege('anon', 'leaderboard_refresh', 'SELECT')",
                Boolean.class)).isFalse();
        jdbc.update("INSERT INTO leaderboard_refresh VALUES (DATE '2001-01-01', now())");
        jdbc.execute("SET LOCAL ROLE authenticated");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM leaderboard_refresh WHERE period_start = DATE '2001-01-01'",
                Integer.class)).isEqualTo(1);
    }

    @Test
    void v14AddsGamificationRecordMilestoneAndStreakMilestonesSetting() {
        assertThat(setting("streak.milestones")).isEqualTo("[3, 7, 14, 30, 50, 100, 200, 365]");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM information_schema.tables WHERE table_name IN "
                + "('gamification_record', 'milestone')", Integer.class)).isEqualTo(2);
    }

    @Test
    void v13AddsSettingsRawAnswersAndServerIssuedAttempts() {
        assertThat(setting("challenge.daily.size_by_minutes")).isEqualTo("{\"5\": 10, \"10\": 12, \"20\": 15, \"30\": 15}");
        assertThat(setting("assessment.abandon_timeout_minutes")).isEqualTo("60");
        assertThat(setting("leaderboard.timezone")).isEqualTo("\"Asia/Ho_Chi_Minh\"");
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM system_setting WHERE description IS NULL OR description = ''", Integer.class)).isZero();
        assertThat(columns("answer_log")).contains("question_type", "question_payload", "user_answer");
        for (String table : List.of("final_test_attempt", "placement_test_attempt", "level_up_attempt")) {
            assertThat(columns(table)).contains("status", "questions", "deadline_at", "submitted_at");
        }
    }

    @Test
    @Transactional
    void v13AllowsOneOpenFinalTestPerTopic() {
        startFinalTest(1);
        assertThatThrownBy(() -> startFinalTest(2)).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    @Transactional
    void v13RequiresScoreWhenFinalTestIsSubmitted() {
        startFinalTest(1);
        assertThatThrownBy(() -> jdbc.update("UPDATE final_test_attempt SET status = 'submitted' WHERE attempt_number = 1"
                + " AND user_id = '13000000-0000-4000-8000-000000000001'")).isInstanceOf(DataIntegrityViolationException.class);
    }

    /** Bài in_progress chưa có điểm vẫn hợp lệ (score/passed nullable). */
    private void startFinalTest(int attemptNumber) {
        jdbc.update("""
                INSERT INTO auth.users (id, email) VALUES ('13000000-0000-4000-8000-000000000001', 'v13@pela.test')
                ON CONFLICT DO NOTHING""");
        jdbc.update("""
                INSERT INTO topic (topic_id, cefr_level, name, order_index)
                VALUES ('13000000-0000-4000-8000-0000000000aa', 'C2', 'V13', 99) ON CONFLICT DO NOTHING""");
        jdbc.update("""
                INSERT INTO final_test_attempt (user_id, topic_id, attempt_number, status, questions, deadline_at)
                VALUES ('13000000-0000-4000-8000-000000000001', '13000000-0000-4000-8000-0000000000aa', ?, 'in_progress',
                        '[]', now() + interval '1 hour')
                """, attemptNumber);
    }

    @Test
    void v4AddsLockoutWindowAndSettings() {
        assertThat(columns("users")).contains("failed_login_window_started_at");
        assertThat(setting("auth.lockout_max_attempts")).isEqualTo("5");
        assertThat(setting("auth.lockout_window_minutes")).isEqualTo("15");
        assertThat(setting("auth.lockout_minutes")).isEqualTo("15");
        assertThat(setting("auth.password_reset_ttl_minutes")).isEqualTo("10");
        // Đã có từ seed V1, V4 không thêm trùng
        assertThat(setting("account.deletion_grace_days")).isEqualTo("30");
    }

    @Test
    void questionBankHasVectorColumn() {
        String type = jdbc.queryForObject("""
                SELECT udt_name FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = 'question_bank'
                  AND column_name = 'embedding_vector'
                """, String.class);
        Integer dimensions = jdbc.queryForObject("""
                SELECT atttypmod FROM pg_attribute
                WHERE attrelid = 'public.question_bank'::regclass AND attname = 'embedding_vector'
                """, Integer.class);

        assertThat(type).isEqualTo("vector");
        assertThat(dimensions).isEqualTo(768);
    }

    @Test
    void v3AddsPromptAndListeningTtsColumns() {
        assertThat(columns("prompt_template")).contains("system_text", "response_schema", "temperature", "note");
        assertThat(columns("listening_clip")).contains("voice_config", "tts_model", "audio_format");
        String voiceConfigDefault = jdbc.queryForObject("""
                SELECT column_default || ' nullable=' || is_nullable FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = 'listening_clip' AND column_name = 'voice_config'
                """, String.class);
        assertThat(voiceConfigDefault).isEqualTo("'{}'::jsonb nullable=NO");
    }

    @Test
    void v3SeedsActivePlaceholderPrompts() {
        List<String> active = jdbc.queryForList(
                "SELECT name FROM prompt_template WHERE is_active AND version = 1 AND body = 'TODO v1' ORDER BY name",
                String.class);
        // writing_grading v1 bị V7 thay bằng v2; rag_question_generation v1 bị V10 thay bằng v2
        assertThat(active).containsExactly("writing_file_extraction");
    }

    @Test
    void v10ActivatesRagQuestionGenerationV2AndAddsGenerationLog() {
        assertThat(jdbc.queryForList(
                "SELECT version FROM prompt_template WHERE name = 'rag_question_generation' AND is_active",
                Integer.class)).containsExactly(2);
        assertThat(jdbc.queryForObject("""
                SELECT temperature::text || '/' || (response_schema->'required')::text
                FROM prompt_template WHERE name = 'rag_question_generation' AND version = 2
                """, String.class)).isEqualTo("0.80/[\"prompt_text\", \"task_type\", \"min_words\", \"max_words\"]");
        assertThat(jdbc.queryForObject(
                "SELECT value::text FROM system_setting WHERE setting_key = 'rag.generation.max_bank_similarity'",
                String.class)).isEqualTo("0.95");
        assertThat(columns("rag_generation_log")).containsExactlyInAnyOrder("log_id", "user_id", "topic", "cefr_level",
                "outcome", "reason", "top1_similarity", "latency_ms", "created_at");
    }

    @Test
    void v11AddsMinLlmBudgetSettingAndBudgetExhaustedReason() {
        assertThat(jdbc.queryForObject("SELECT value::text FROM system_setting WHERE setting_key = 'rag.generation.min_llm_ms'",
                String.class)).isEqualTo("2000");
        assertThat(jdbc.queryForObject("""
                SELECT pg_get_constraintdef(oid) FROM pg_constraint
                WHERE conrelid = 'rag_generation_log'::regclass AND conname = 'rag_generation_log_reason_check'
                """, String.class)).contains("BUDGET_EXHAUSTED", "BELOW_THRESHOLD", "UPSTREAM_ERROR");
    }

    @Test
    void thinkingLevelIsLowForPromptsWithATimeBudget() {
        assertThat(columns("prompt_template")).contains("thinking_level");
        assertThat(jdbc.queryForList("SELECT name || ' v' || version || '=' || thinking_level FROM prompt_template "
                + "WHERE thinking_level IS NOT NULL AND name <> 'writing_extraction' ORDER BY name", String.class))
                .containsExactly("rag_question_generation v2=LOW", "writing_grading v4=LOW");
    }

    @Test
    void v40GivesEachGradingCallTwentySeconds() {
        assertThat(jdbc.queryForObject("SELECT value::text FROM system_setting WHERE setting_key = 'ai.grading_timeout_ms'",
                String.class)).isEqualTo("20000");
    }

    @Test
    void v38ActivatesWritingGradingV4AndKeepsV3() {
        List<Integer> active = jdbc.queryForList(
                "SELECT version FROM prompt_template WHERE name = 'writing_grading' AND is_active", Integer.class);
        assertThat(active).containsExactly(4);
        assertThat(jdbc.queryForList("SELECT version FROM prompt_template WHERE name = 'writing_grading' AND NOT is_active"
                + " ORDER BY version", Integer.class)).containsExactly(1, 2, 3);
    }

    @Test
    @Transactional
    void onlyOneActivePromptPerName() {
        // Bản không active thêm được thoải mái
        jdbc.update("INSERT INTO prompt_template (name, version, body, is_active) VALUES ('writing_grading', 90, 'draft', false)");

        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO prompt_template (name, version, body, is_active) VALUES ('writing_grading', 91, 'x', true)"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uq_prompt_active");
    }

    @Test
    @Transactional
    void importJobAcceptsListeningCsvKind() {
        UUID adminId = UUID.randomUUID();
        // Trigger trên auth.users (V1) tự tạo public.users
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, 'admin@example.test')", adminId);

        jdbc.update("""
                INSERT INTO import_job (kind, files, total_bytes, created_by)
                VALUES ('listening_csv', '[{"path":"imports/sample.csv","bytes":10}]', 10, ?)
                """, adminId);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM import_job WHERE kind = 'listening_csv' AND created_by = ?",
                Integer.class, adminId))
                .isEqualTo(1);

        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO import_job (kind, files, total_bytes, created_by)
                VALUES ('unknown_kind', '[]', 10, ?)
                """, adminId))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("import_job_kind_check");
    }

    @Test
    void v3AddsAiAndListeningSettings() {
        List<String> keys = jdbc.queryForList("SELECT setting_key FROM system_setting", String.class);
        assertThat(keys).contains("ai.model.text", "ai.model.embedding", "ai.embedding.dimensions", "ai.model.tts",
                "ai.tts.sample_rate", "ai.tts.style_by_level", "listening.max_speakers", "listening.max_chars",
                "star.writing_bands", "ai.safety.block_threshold");

        // V6 đổi model text; V5 chọn model TTS, V6 sửa tên model dự phòng trong mô tả
        assertThat(setting("ai.model.text")).isEqualTo("\"gemini-3.8-flash\"");
        assertThat(setting("ai.model.tts")).isEqualTo("\"gemini-3.8-flash-tts\"");
        assertThat(jdbc.queryForObject("SELECT description FROM system_setting WHERE setting_key = 'ai.model.tts'", String.class))
                .contains("gemini-3.8-flash-lite-tts")
                .doesNotContain("gemini-3.8-flash-tts-lite");
        assertThat(setting("ai.embedding.dimensions")).isEqualTo("768");
        assertThat(jdbc.queryForObject(
                "SELECT value->'B1' #>> '{}' FROM system_setting WHERE setting_key = 'ai.tts.style_by_level'", String.class))
                .isEqualTo("Natural pace");
        assertThat(jdbc.queryForObject(
                "SELECT jsonb_array_length(value) FROM system_setting WHERE setting_key = 'star.writing_bands'", Integer.class))
                .isEqualTo(5);
        assertThat(jdbc.queryForObject(
                "SELECT description FROM system_setting WHERE setting_key = 'import.max_audio_mb'", String.class))
                .startsWith("Không dùng từ SRS 4.2");
    }

    private List<String> columns(String table) {
        return jdbc.queryForList(
                "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ?",
                String.class, table);
    }

    private String setting(String key) {
        return jdbc.queryForObject("SELECT value::text FROM system_setting WHERE setting_key = ?", String.class, key);
    }
}
