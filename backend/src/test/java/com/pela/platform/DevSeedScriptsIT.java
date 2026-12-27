package com.pela.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pela.support.PgvectorContainer;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.UUID;
import java.util.stream.Collectors;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

/**
 * P10: migration + seed dev chạy lại được (không lỗi, không nhân bản dữ liệu), và hai script dev
 * {@code tools/dev/refresh-demo-dates.sql}, {@code tools/dev/attach-demo-data.sql} chạy lại được và chỉ đụng dữ liệu của mình.
 * Database riêng trong container pgvector dùng chung; không dùng Spring context.
 */
class DevSeedScriptsIT {

    private static final String DB = "dev_seed_scripts";
    private static final String SEED_LEARNER_2 = "de5e0000-0000-4000-8000-000000000002";
    private static final String VN_TODAY = "(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date";

    private static String url;
    private static JdbcTemplate jdbc;
    private static Flyway flyway;

    @BeforeAll
    static void migrate() {
        url = PgvectorContainer.jdbcUrlFor(DB);
        var c = PgvectorContainer.instance();
        jdbc = new JdbcTemplate(new DriverManagerDataSource(url, c.getUsername(), c.getPassword()));
        flyway = Flyway.configure()
                .dataSource(url, c.getUsername(), c.getPassword())
                .locations("classpath:db/stub", "filesystem:../db/migrations", "filesystem:../db/seed")
                .load();
        flyway.migrate();
    }

    @Test
    void migrationsAndSeedRunTwiceWithoutDuplicates() throws Exception {
        String before = counts();
        // DB nạp seed từ trước API-94 còn khoá app_version
        assertThat(jdbc.update("UPDATE app_report SET context = context - 'appVersion' || '{\"app_version\":\"0.1.0\"}'")).isEqualTo(3);

        // Lần 2 qua Flyway: không còn gì pending, không lỗi
        assertThat(flyway.migrate().migrationsExecuted).isZero();
        // Ép chạy lại nội dung mọi file seed như khi file đổi checksum (R__ chạy lại toàn bộ)
        for (String file : new String[] {"R__dev_seed.sql", "R__dev_seed_learners.sql", "R__dev_seed_writing_prompts.sql"}) {
            runScript(Files.readString(Path.of("../db/seed", file), StandardCharsets.UTF_8), true);
        }

        assertThat(counts()).isEqualTo(before);
        assertThat(count("SELECT count(*) FROM app_report WHERE context ->> 'appVersion' = '0.1.0' AND NOT context ?? 'app_version'")).isEqualTo(3);
    }

    @Test
    void seedHasContentAndDemoLearnerStates() {
        // Mỗi Topic >= 24 từ để Final Test rút 20 câu (BR-20); A1 và A2 có 3 Topic
        assertThat(jdbc.queryForList("""
                SELECT t.cefr_level || ' ' || t.name || ' ' || count(DISTINCT lv.vocab_id)
                FROM topic t JOIN lesson l USING (topic_id) JOIN lesson_vocab lv USING (lesson_id)
                GROUP BY t.topic_id HAVING count(DISTINCT lv.vocab_id) < 24
                """, String.class)).isEmpty();
        assertThat(count("SELECT count(*) FROM topic WHERE cefr_level = 'A1'")).isEqualTo(3);
        assertThat(count("SELECT count(*) FROM topic WHERE cefr_level = 'A2'")).isEqualTo(3);
        assertThat(count("""
                SELECT count(*) FROM vocabulary v JOIN lesson_vocab USING (vocab_id)
                WHERE v.ipa IS NULL OR v.part_of_speech IS NULL OR v.example_sentence IS NULL
                """)).isZero();

        assertThat(count("SELECT count(*) FROM users WHERE user_id::text LIKE 'de5e0000-%'")).isEqualTo(8);
        assertThat(count("SELECT count(*) FROM streak WHERE current_streak >= 30")).isGreaterThanOrEqualTo(1);
        assertThat(count("SELECT count(*) FROM streak WHERE broken_streak > 0 AND broken_on = " + VN_TODAY + " - 1"))
                .isEqualTo(1);
        assertThat(count("""
                SELECT count(*) FROM review_card WHERE in_pool AND next_review_date <= %s AND NOT needs_reinforcement
                """.formatted(VN_TODAY))).isGreaterThanOrEqualTo(6);
        assertThat(count("SELECT count(*) FROM review_card WHERE needs_reinforcement AND easiness_factor = 1.30"))
                .isGreaterThanOrEqualTo(2);
        assertThat(count("""
                SELECT count(*) FROM topic_progress tp
                WHERE user_id::text LIKE 'de5e0000-%' AND status = 'locked' AND stars_earned_since_lock = 25
                  AND (SELECT count(*) FROM final_test_attempt f
                       WHERE f.user_id = tp.user_id AND f.topic_id = tp.topic_id AND NOT f.passed) = 3
                """)).isEqualTo(1);
        assertThat(count("""
                SELECT count(*) FROM leaderboard_entry
                WHERE period = 'weekly' AND period_start = date_trunc('week', %s)::date
                """.formatted(VN_TODAY))).isGreaterThanOrEqualTo(5);
        assertThat(count("SELECT count(*) FROM friendship WHERE status = 'pending' AND friendship_id::text LIKE 'de5ef000-%'"))
                .isEqualTo(1);
        assertThat(count("SELECT count(*) FROM user_block")).isEqualTo(2);
        assertThat(count("SELECT count(*) FROM user_report WHERE status = 'open'")).isGreaterThanOrEqualTo(1);
        assertThat(count("SELECT count(*) FROM app_report")).isGreaterThanOrEqualTo(1);
        assertThat(count("SELECT count(*) FROM app_rating")).isGreaterThanOrEqualTo(1);
    }

    @Test
    void refreshDemoDatesShiftsOnlySeedRowsAndIsIdempotent() throws Exception {
        UUID outsider = newAccount("outsider@pela.test");
        jdbc.update("INSERT INTO streak (user_id, current_streak, broken_streak, broken_on) VALUES (?, 0, 4, date '2026-01-10')",
                outsider);
        String brokenBefore = jdbc.queryForObject(
                "SELECT broken_on::text FROM streak WHERE user_id = '" + SEED_LEARNER_2 + "'", String.class);

        // Giả lập seed đã chạy 3 ngày trước
        jdbc.update("UPDATE dev.seed_meta SET value = value - 3 WHERE key = 'anchor_date'");
        runScript(read("../tools/dev/refresh-demo-dates.sql"), false);

        assertThat(jdbc.queryForObject("SELECT (value = " + VN_TODAY + ") FROM dev.seed_meta", Boolean.class)).isTrue();
        assertThat(jdbc.queryForObject("SELECT broken_on - date '" + brokenBefore + "' FROM streak WHERE user_id = '"
                + SEED_LEARNER_2 + "'", Integer.class)).isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT broken_on::text FROM streak WHERE user_id = ?", String.class, outsider))
                .isEqualTo("2026-01-10");

        String afterFirst = demoDates();
        runScript(read("../tools/dev/refresh-demo-dates.sql"), false);
        assertThat(demoDates()).isEqualTo(afterFirst);

        // Trả dữ liệu về như cũ cho test khác: anchor ở tương lai 3 ngày -> refresh dời lùi 3 ngày
        jdbc.update("UPDATE dev.seed_meta SET value = value + 3 WHERE key = 'anchor_date'");
        runScript(read("../tools/dev/refresh-demo-dates.sql"), false);
        assertThat(jdbc.queryForObject("SELECT broken_on::text FROM streak WHERE user_id = '" + SEED_LEARNER_2 + "'",
                String.class)).isEqualTo(brokenBefore);
    }

    @Test
    void attachDemoDataIsRepeatableAndKeepsRealData() throws Exception {
        UUID fresh = newAccount("attach-fresh@pela.test");
        attach("attach-fresh@pela.test");
        String first = ownedRows(fresh);
        assertThat(count("SELECT count(*) FROM review_card WHERE user_id = '" + fresh + "' AND next_review_date <= "
                + VN_TODAY)).isEqualTo(8);
        assertThat(count("SELECT stars_earned_since_lock FROM topic_progress WHERE user_id = '" + fresh + "'"))
                .isEqualTo(25);
        assertThat(count("SELECT count(*) FROM final_test_attempt WHERE user_id = '" + fresh + "'")).isEqualTo(3);
        assertThat(count("SELECT current_streak FROM streak WHERE user_id = '" + fresh + "'")).isEqualTo(7);

        attach("attach-fresh@pela.test");
        assertThat(ownedRows(fresh)).isEqualTo(first);

        // Tài khoản đã có dữ liệu thật: giữ nguyên, kể cả khi chạy lại (chế độ làm mới không xoá)
        UUID real = newAccount("attach-real@pela.test");
        jdbc.update("INSERT INTO streak (user_id, current_streak, longest_streak) VALUES (?, 99, 99)", real);
        jdbc.update("""
                INSERT INTO topic_progress (user_id, topic_id, status)
                VALUES (?, '70000000-0000-4000-8000-000000000003', 'in_progress')
                """, real);
        attach("attach-real@pela.test");
        attach("attach-real@pela.test");
        assertThat(count("SELECT current_streak FROM streak WHERE user_id = '" + real + "'")).isEqualTo(99);
        assertThat(jdbc.queryForObject("SELECT status FROM topic_progress WHERE user_id = ?", String.class, real))
                .isEqualTo("in_progress");
        assertThat(count("SELECT count(*) FROM final_test_attempt WHERE user_id = '" + real + "'")).isZero();
        assertThat(count("SELECT count(*) FROM review_card WHERE user_id = '" + real + "'")).isEqualTo(12);

        // Dữ liệu seed của learner giả không bị đụng bởi chế độ làm mới
        assertThat(count("SELECT count(*) FROM friendship WHERE friendship_id::text LIKE 'de5ef000-%'")).isEqualTo(5);
    }

    @Test
    void attachDemoDataFailsForUnknownEmail() {
        assertThatThrownBy(() -> attach("nobody@pela.test"))
                .isInstanceOf(SQLException.class)
                .hasMessageContaining("không tìm thấy tài khoản");
        assertThat(count("SELECT count(*) FROM dev.demo_ledger l LEFT JOIN users u USING (user_id) WHERE u.user_id IS NULL"))
                .isZero();
    }

    private static UUID newAccount(String email) {
        UUID id = UUID.nameUUIDFromBytes(email.getBytes(StandardCharsets.UTF_8));
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?) ON CONFLICT DO NOTHING", id, email);
        return id;
    }

    /** Chạy như psql: bỏ dòng lệnh của psql (\set) và thay biến :'email'. */
    private static void attach(String email) throws IOException, SQLException {
        String sql = read("../tools/dev/attach-demo-data.sql").lines()
                .filter(line -> !line.startsWith("\\"))
                .collect(Collectors.joining("\n"))
                .replace(":'email'", "'" + email.replace("'", "''") + "'");
        runScript(sql, false);
    }

    /**
     * Gửi nguyên script trong một lần execute (pgjdbc tự tách câu lệnh, hiểu $$…$$).
     * wrapInTransaction: như Flyway chạy R__ trong một transaction (temp table ON COMMIT DROP).
     */
    private static void runScript(String sql, boolean wrapInTransaction) throws SQLException {
        var c = PgvectorContainer.instance();
        try (Connection conn = DriverManager.getConnection(url, c.getUsername(), c.getPassword());
                Statement st = conn.createStatement()) {
            conn.setAutoCommit(!wrapInTransaction);
            st.execute(sql);
            if (wrapInTransaction) {
                conn.commit();
            }
        }
    }

    private static String read(String path) throws IOException {
        return Files.readString(Path.of(path), StandardCharsets.UTF_8);
    }

    private static String counts() {
        String[] tables = {"topic", "lesson", "vocabulary", "lesson_vocab", "question_bank", "listening_clip", "users",
            "learner_profile", "level_progress", "streak", "streak_day", "topic_progress", "lesson_progress",
            "final_test_attempt", "review_card", "star_event", "user_stats", "leaderboard_entry", "friendship",
            "user_block", "user_report", "app_report", "app_rating", "notification", "system_setting", "dev.seed_meta"};
        StringBuilder sb = new StringBuilder();
        for (String t : tables) {
            sb.append(t).append('=').append(count("SELECT count(*) FROM " + t)).append(' ');
        }
        return sb.toString();
    }

    private static String demoDates() {
        return jdbc.queryForObject("""
                SELECT (SELECT string_agg(broken_on || '/' || last_active_date, ',' ORDER BY user_id) FROM streak
                        WHERE user_id::text LIKE 'de5e0000-%')
                    || '|' || (SELECT string_agg(next_review_date::text, ',' ORDER BY card_id) FROM review_card
                        WHERE card_id::text LIKE 'de5ec0%')
                    || '|' || (SELECT string_agg(local_date || '/' || local_week_start, ',' ORDER BY event_id) FROM star_event
                        WHERE event_id::text LIKE 'de5e50%')
                    || '|' || (SELECT string_agg(local_date::text, ',' ORDER BY user_id, local_date) FROM streak_day
                        WHERE user_id::text LIKE 'de5e0000-%')
                """, String.class);
    }

    private static String ownedRows(UUID user) {
        return jdbc.queryForObject("""
                SELECT (SELECT string_agg(card_id::text, ',' ORDER BY card_id) FROM review_card WHERE user_id = ?)
                    || '|' || (SELECT string_agg(event_id::text, ',' ORDER BY event_id) FROM star_event WHERE user_id = ?)
                    || '|' || (SELECT count(*) FROM streak_day WHERE user_id = ?)
                    || '|' || (SELECT count(*) FROM friendship WHERE user_id = ? OR friend_id = ?)
                    || '|' || (SELECT count(*) FROM leaderboard_entry WHERE user_id = ?)
                    || '|' || (SELECT count(*) FROM dev.demo_ledger WHERE user_id = ?)
                    || '|' || (SELECT count(*) FROM notification WHERE user_id = ?)
                """, String.class, user, user, user, user, user, user, user, user);
    }

    private static int count(String sql) {
        Integer n = jdbc.queryForObject(sql, Integer.class);
        return n == null ? 0 : n;
    }
}
