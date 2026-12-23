package com.pela.gamification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.gamification.application.port.in.RecomputeLeaderboardUseCase;
import com.pela.gamification.application.port.in.RecordAchievementUseCase;
import com.pela.gamification.application.port.in.RecordSessionCompletedUseCase;
import com.pela.gamification.application.port.in.RecordSessionCompletedUseCase.Command;
import com.pela.gamification.application.port.in.RecordSessionCompletedUseCase.Result;
import com.pela.gamification.domain.SessionSource;
import com.pela.listening.application.port.in.BackfillListeningCompletedEventsUseCase;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.support.PostgresIntegrationTest;
import com.pela.writing.application.port.in.BackfillWritingGradedEventsUseCase;
import com.pela.writing.application.port.out.WritingGradedEventPort;
import com.pela.writing.application.port.out.WritingGradedEventPort.WritingGraded;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** UC-12, UC-13, BR-10, BR-11, BR-12, BR-20, BR-22, BR-27, BR-31, BR-36 trên PostgreSQL thật. */
@AutoConfigureMockMvc
class GamificationIT extends PostgresIntegrationTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    /** Thứ Tư 09/12/2026 10:00 giờ Việt Nam. */
    private static final Instant WED_VN_10 = Instant.parse("2026-12-09T03:00:00Z");

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    RecordSessionCompletedUseCase sessions;

    @Autowired
    RecordAchievementUseCase achievements;

    @Autowired
    RecomputeLeaderboardUseCase leaderboard;
    @Autowired
    com.pela.gamification.application.port.in.LearnerStatsUseCase learnerStats;

    @Autowired
    WritingGradedEventPort writingEvents;

    @Autowired
    BackfillWritingGradedEventsUseCase writingBackfill;

    @Autowired
    BackfillListeningCompletedEventsUseCase listeningBackfill;

    @Autowired
    com.pela.roadmap.application.port.out.TopicProgressPort topicProgress;

    @MockitoBean
    ClockPort clock;

    private UUID learner;

    @BeforeEach
    void setUp() {
        when(clock.now()).thenReturn(WED_VN_10);
        learner = createUser("Asia/Ho_Chi_Minh");
    }

    private Result record(UUID user, SessionSource source, UUID sourceId, int rating, int added, Instant at,
            UUID lessonId) {
        return sessions.record(new Command(user, source, sourceId, rating, added, at, lessonId));
    }

    private int starTotal(UUID user) {
        return jdbc.queryForObject("SELECT star_total FROM user_stats WHERE user_id = ?", Integer.class, user);
    }

    private int starEvents(UUID user) {
        return jdbc.queryForObject("SELECT COALESCE(sum(stars), 0) FROM star_event WHERE user_id = ?", Integer.class,
                user);
    }

    @Test
    void lessonReplayAddsOnlyImprovementAndDuplicateIsIgnored() {
        UUID lesson = createLockedTopicLesson(learner, 0, "available");
        Result first = record(learner, SessionSource.LESSON, UUID.randomUUID(), 3, 3, WED_VN_10, lesson);
        assertThat(first.starsAdded()).isEqualTo(3);

        UUID replayId = UUID.randomUUID();
        Result replay = record(learner, SessionSource.LESSON, replayId, 5, 2, WED_VN_10, lesson);
        assertThat(replay.starsAdded()).isEqualTo(2);
        assertThat(starTotal(learner)).isEqualTo(5);

        Result again = record(learner, SessionSource.LESSON, replayId, 5, 2, WED_VN_10, lesson);
        assertThat(again.duplicate()).isTrue();
        assertThat(starTotal(learner)).isEqualTo(5);
        assertThat(starEvents(learner)).isEqualTo(5);
        // ADR 0007: đếm Lesson khác nhau, phiên làm lại không tăng bộ đếm
        assertThat(jdbc.queryForObject("SELECT lessons_completed FROM user_stats WHERE user_id = ?", Integer.class,
                learner)).isEqualTo(1);
        UUID secondLesson = createLockedTopicLesson(learner, 0, "available");
        record(learner, SessionSource.LESSON, UUID.randomUUID(), 2, 2, WED_VN_10, secondLesson);
        assertThat(jdbc.queryForObject("SELECT lessons_completed FROM user_stats WHERE user_id = ?", Integer.class,
                learner)).isEqualTo(2);
        // Phiên làm lại không vượt kết quả cũ: không có star_event (stars 1–6) nhưng vẫn tính streak
        record(learner, SessionSource.LESSON, UUID.randomUUID(), 4, 0, WED_VN_10, lesson);
        assertThat(starEvents(learner)).isEqualTo(5 + 2);   // + 2 sao của Lesson thứ hai
        assertThat(jdbc.queryForObject("SELECT current_streak FROM streak WHERE user_id = ?", Integer.class, learner))
                .isEqualTo(1);
    }

    @Test
    void unlockCounterGrantsOneAttemptAtThirtyAndResets() {
        UUID lesson = createLockedTopicLesson(learner, 25, "locked");
        UUID topic = jdbc.queryForObject("SELECT topic_id FROM lesson WHERE lesson_id = ?", UUID.class, lesson);

        // Listening: chỉ phần tăng được cộng (2), không phải rating (5); phần tăng 0 thì không cộng
        UUID clip = UUID.randomUUID();
        record(learner, SessionSource.LISTENING, UUID.randomUUID(), 5, 2, WED_VN_10, clip);
        assertThat(counter(learner, topic)).isEqualTo(27);
        record(learner, SessionSource.LISTENING, UUID.randomUUID(), 4, 0, WED_VN_10, clip);
        assertThat(counter(learner, topic)).isEqualTo(27);
        assertThat(jdbc.queryForObject("SELECT listening_completed FROM user_stats WHERE user_id = ?", Integer.class,
                learner)).isEqualTo(1);
        // Weekly 6 sao: 27 + 6 = 33 ≥ 30 → mở 1 lượt, bộ đếm về 0
        Result weekly = record(learner, SessionSource.WEEKLY, UUID.randomUUID(), 6, 0, WED_VN_10, null);
        assertThat(weekly.unlockedTopicIds()).containsExactly(topic);
        assertThat(counter(learner, topic)).isZero();
        assertThat(jdbc.queryForObject("SELECT unlock_cycle FROM topic_progress WHERE user_id = ? AND topic_id = ?",
                Integer.class, learner, topic)).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT status FROM topic_progress WHERE user_id = ? AND topic_id = ?",
                String.class, learner, topic)).isEqualTo("in_progress");
    }

    @Test
    void lockedTopicLessonReplayCountsFullRatingOtherLessonsDoNot() {
        UUID lockedLesson = createLockedTopicLesson(learner, 25, "locked");
        UUID topic = jdbc.queryForObject("SELECT topic_id FROM lesson WHERE lesson_id = ?", UUID.class, lockedLesson);
        UUID otherLesson = createLockedTopicLesson(learner, 0, "available");

        record(learner, SessionSource.LESSON, UUID.randomUUID(), 4, 0, WED_VN_10, otherLesson);
        assertThat(counter(learner, topic)).isEqualTo(25);
        // Làm lại Lesson của Topic đang khoá: bộ đếm nhận đủ 4 sao, star_total chỉ nhận phần tăng (0)
        record(learner, SessionSource.LESSON, UUID.randomUUID(), 4, 0, WED_VN_10, lockedLesson);
        assertThat(counter(learner, topic)).isEqualTo(29);
        assertThat(starTotal(learner)).isZero();
        Result r = record(learner, SessionSource.DAILY, UUID.randomUUID(), 5, 0, WED_VN_10, null);
        assertThat(r.unlockedTopicIds()).containsExactly(topic);
        assertThat(counter(learner, topic)).isZero();
        assertThat(jdbc.queryForObject("SELECT locked_at IS NOT NULL FROM topic_progress WHERE user_id = ? AND topic_id = ?",
                Boolean.class, learner, topic)).isTrue();
        // Đã mở rồi: lệnh mở lần hai (phiên đồng thời) không mở thêm lượt
        assertThat(topicProgress.grantAttempt(learner, topic, 30, 30, WED_VN_10)).isFalse();
        assertThat(jdbc.queryForObject("SELECT unlock_cycle FROM topic_progress WHERE user_id = ? AND topic_id = ?",
                Integer.class, learner, topic)).isEqualTo(2);
    }

    private int counter(UUID user, UUID topic) {
        return jdbc.queryForObject(
                "SELECT stars_earned_since_lock FROM topic_progress WHERE user_id = ? AND topic_id = ?",
                Integer.class, user, topic);
    }

    @Test
    void streakRestoreEndpointsAndHistory() throws Exception {
        // Học Thứ Hai 07/12 (VN), lỡ Thứ Ba 08/12, hôm nay Thứ Tư 09/12
        record(learner, SessionSource.DAILY, UUID.randomUUID(), 3, 0, Instant.parse("2026-12-06T18:00:00Z"), null);
        record(learner, SessionSource.DAILY, UUID.randomUUID(), 3, 0, Instant.parse("2026-12-07T03:00:00Z"), null);

        mvc.perform(as(get("/v1/streak"), learner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.currentStreak").value(0))
                .andExpect(jsonPath("$.restore.available").value(true))
                .andExpect(jsonPath("$.restore.missedDate").value("2026-12-08"));
        mvc.perform(as(post("/v1/streak/restore"), learner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.currentStreak").value(1))
                .andExpect(jsonPath("$.activeToday").value(false))
                .andExpect(jsonPath("$.restore.restoresUsed").value(1));
        mvc.perform(as(post("/v1/streak/restore"), learner)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("STREAK_RESTORE_NOT_AVAILABLE"));
        // Học hôm nay thì streak mới tăng
        record(learner, SessionSource.WRITING, UUID.randomUUID(), 0, 0, WED_VN_10, null);
        mvc.perform(as(get("/v1/streak"), learner)).andExpect(jsonPath("$.currentStreak").value(2));
        mvc.perform(as(get("/v1/streak/history").param("month", "2026-12"), learner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.days[0].date").value("2026-12-07"))
                .andExpect(jsonPath("$.days[1].kind").value("restored"))
                .andExpect(jsonPath("$.days[2].kind").value("active"));
        mvc.perform(as(get("/v1/streak/history").param("month", "12-2026"), learner))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void streakRestoreLimitAndTwoMissedDays() throws Exception {
        record(learner, SessionSource.DAILY, UUID.randomUUID(), 3, 0, Instant.parse("2026-12-07T03:00:00Z"), null);
        jdbc.update("UPDATE streak SET restores_used = 3, restores_month = DATE '2026-12-01' WHERE user_id = ?", learner);
        mvc.perform(as(post("/v1/streak/restore"), learner)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("STREAK_RESTORE_LIMIT_REACHED"));

        UUID other = createUser("Asia/Ho_Chi_Minh");
        record(other, SessionSource.DAILY, UUID.randomUUID(), 3, 0, Instant.parse("2026-12-06T03:00:00Z"), null);
        mvc.perform(as(post("/v1/streak/restore"), other)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("STREAK_RESTORE_NOT_AVAILABLE"));
    }

    @Test
    void streakUsesLearnerLocalDay() {
        UUID ny = createUser("America/New_York");
        when(clock.now()).thenReturn(Instant.parse("2026-12-09T06:00:00Z"));   // thời điểm hoàn thành không ở tương lai
        // 23:30 ngày 08/12 ở New York và 00:30 ngày 09/12 New York: hai ngày khác nhau → streak 2
        record(ny, SessionSource.DAILY, UUID.randomUUID(), 3, 0, Instant.parse("2026-12-09T04:30:00Z"), null);
        record(ny, SessionSource.DAILY, UUID.randomUUID(), 3, 0, Instant.parse("2026-12-09T05:30:00Z"), null);
        assertThat(jdbc.queryForObject("SELECT current_streak FROM streak WHERE user_id = ?", Integer.class, ny))
                .isEqualTo(2);
        assertThat(jdbc.queryForList("SELECT local_date::text FROM star_event WHERE user_id = ? ORDER BY earned_at",
                String.class, ny)).containsExactly("2026-12-08", "2026-12-09");
    }

    @Test
    void weeklyLeaderboardBoundaryIsVietnamMonday() throws Exception {
        // Thứ Hai 07/12 00:00 VN = 06/12 17:00Z
        when(clock.now()).thenReturn(Instant.parse("2026-12-06T17:30:00Z"));
        UUID friend = createUser("Asia/Ho_Chi_Minh");
        befriend(learner, friend);
        jdbc.update("UPDATE users SET cefr_level = 'B1' WHERE user_id = ?", friend);
        record(learner, SessionSource.DAILY, UUID.randomUUID(), 4, 0, Instant.parse("2026-12-06T16:59:00Z"), null);
        record(learner, SessionSource.DAILY, UUID.randomUUID(), 2, 0, Instant.parse("2026-12-06T17:00:00Z"), null);
        record(friend, SessionSource.DAILY, UUID.randomUUID(), 5, 0, Instant.parse("2026-12-06T17:10:00Z"), null);
        leaderboard.recompute();

        JsonNode weekly = read(mvc.perform(as(get("/v1/leaderboard").param("scope", "friends")
                .param("period", "weekly"), learner)).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString());
        assertThat(weekly.path("periodStart").asText()).isEqualTo("2026-12-07");
        assertThat(weekly.path("entries")).hasSize(2);
        assertThat(weekly.at("/entries/0/userId").asText()).isEqualTo(friend.toString());
        // API-61: bậc học hiện tại; chưa xếp lớp thì null
        assertThat(weekly.at("/entries/0/cefrLevel").asText()).isEqualTo("B1");
        assertThat(weekly.at("/me").has("cefrLevel")).isTrue();
        assertThat(weekly.at("/me/cefrLevel").isNull()).isTrue();
        assertThat(weekly.at("/me/starTotal").asInt()).isEqualTo(2);
        assertThat(weekly.at("/me/rank").asInt()).isEqualTo(2);

        JsonNode allTime = read(mvc.perform(as(get("/v1/leaderboard").param("scope", "friends")
                .param("period", "all_time"), learner)).andReturn().getResponse().getContentAsString());
        assertThat(allTime.at("/me/starTotal").asInt()).isEqualTo(6);
        assertThat(allTime.at("/me/rank").asInt()).isEqualTo(1);
        assertThat(allTime.at("/me/isMe").asBoolean()).isTrue();

        mvc.perform(as(get("/v1/leaderboard").param("scope", "everyone"), learner))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void friendsScopeExcludesBlockedEitherWay() throws Exception {
        UUID friend = createUser("Asia/Ho_Chi_Minh");
        UUID blocked = createUser("Asia/Ho_Chi_Minh");
        UUID blocker = createUser("Asia/Ho_Chi_Minh");
        befriend(learner, friend);
        befriend(blocked, learner);
        befriend(learner, blocker);
        jdbc.update("INSERT INTO user_block (blocker_id, blocked_id) VALUES (?, ?)", learner, blocked);
        jdbc.update("INSERT INTO user_block (blocker_id, blocked_id) VALUES (?, ?)", blocker, learner);
        leaderboard.recompute();

        JsonNode body = read(mvc.perform(as(get("/v1/leaderboard").param("scope", "friends")
                .param("period", "all_time"), learner)).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString());
        List<String> ids = body.path("entries").findValuesAsText("userId");
        assertThat(ids).containsExactlyInAnyOrder(learner.toString(), friend.toString());
    }

    @Test
    void unavailableLearnersLeaveTheBoardWithoutGapsAndReturnWithTheirStars() throws Exception {
        // K35: số sao rất lớn để ba người này luôn đứng đầu, bất kể dữ liệu của test khác
        UUID first = createUser("Asia/Ho_Chi_Minh");
        UUID second = createUser("Asia/Ho_Chi_Minh");
        UUID third = createUser("Asia/Ho_Chi_Minh");
        giveStars(first, 3000);
        giveStars(second, 2000);
        giveStars(third, 1500);
        leaderboard.recompute();
        assertThat(globalRank(first)).isEqualTo(1);
        assertThat(globalRank(third)).isEqualTo(3);

        for (String hidden : List.of("suspended", "pending_deletion")) {
            jdbc.update("UPDATE users SET status = ? WHERE user_id = ?", hidden, first);
            leaderboard.recompute();
            assertThat(jdbc.queryForObject("SELECT count(*) FROM leaderboard_entry WHERE user_id = ?", Integer.class,
                    first)).isZero();
            assertThat(globalRank(second)).isEqualTo(1);
            assertThat(globalRank(third)).isEqualTo(2);
            // Admin vẫn thấy hạng thật của người bị ẩn
            assertThat(learnerStats.allTimeRank(first)).hasValue(1);
        }
        assertThat(learnerStats.allTimeRank(third)).hasValue(2);
        assertThat(learnerStats.allTimeRank(createUser("Asia/Ho_Chi_Minh"))).isEmpty();

        jdbc.update("UPDATE users SET status = 'active' WHERE user_id = ?", first);
        leaderboard.recompute();
        assertThat(globalRank(first)).isEqualTo(1);
        assertThat(jdbc.queryForList("SELECT star_total FROM leaderboard_entry WHERE user_id = ?", Integer.class, first))
                .containsOnly(15000);
        jdbc.update("DELETE FROM star_event WHERE user_id IN (?, ?, ?)", first, second, third);
    }

    private void giveStars(UUID user, int sessions) {
        jdbc.update("""
                INSERT INTO star_event (user_id, source, source_id, stars, earned_at, local_date, local_week_start)
                SELECT ?, 'daily', gen_random_uuid(), 5, ?, DATE '2026-12-09', DATE '2026-12-07'
                FROM generate_series(1, ?)
                """, user, java.sql.Timestamp.from(WED_VN_10), sessions);
    }

    private int globalRank(UUID user) throws Exception {
        int[] ranks = new int[2];
        String[] periods = {"weekly", "all_time"};
        for (int i = 0; i < periods.length; i++) {
            ranks[i] = read(mvc.perform(as(get("/v1/leaderboard").param("scope", "global").param("period", periods[i]),
                    user)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString())
                    .at("/me/rank").asInt();
        }
        assertThat(ranks[0]).isEqualTo(ranks[1]);
        return ranks[1];
    }

    @Test
    void globalTopIncludesOwnRankWhenOutsideTop() throws Exception {
        int topN = jdbc.queryForObject("SELECT value::text::int FROM system_setting WHERE setting_key = "
                + "'leaderboard.global_top_n'", Integer.class);
        for (int i = 0; i < topN + 1; i++) {
            UUID u = createUser("Asia/Ho_Chi_Minh");
            // Mỗi người 200 phiên × 5 sao = 1000 sao, chắc chắn vượt dữ liệu của các test khác
            jdbc.update("""
                    INSERT INTO star_event (user_id, source, source_id, stars, earned_at, local_date, local_week_start)
                    SELECT ?, 'daily', gen_random_uuid(), 5, ?, DATE '2026-12-09', DATE '2026-12-07'
                    FROM generate_series(1, 200)
                    """, u, java.sql.Timestamp.from(WED_VN_10));
        }
        record(learner, SessionSource.DAILY, UUID.randomUUID(), 1, 0, WED_VN_10, null);
        leaderboard.recompute();

        JsonNode body = read(mvc.perform(as(get("/v1/leaderboard").param("scope", "global")
                .param("period", "weekly"), learner)).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString());
        assertThat(body.path("entries")).hasSize(topN);
        assertThat(body.path("entries").findValuesAsText("userId")).doesNotContain(learner.toString());
        assertThat(body.at("/me/userId").asText()).isEqualTo(learner.toString());
        assertThat(body.at("/me/rank").asInt()).isGreaterThan(topN);
        assertThat(body.at("/me/starTotal").asInt()).isEqualTo(1);
    }

    /** SI-4: bạn vượt hạng thì báo, mỗi ngày một lần, người nhiều sao nhất; V34: mỗi lần tính lại ghi một dòng. */
    @Test
    void friendOvertakeNotifiesOncePerDayAndEveryRecomputeIsAnnounced() {
        UUID near = createUser("Asia/Ho_Chi_Minh");
        UUID top = createUser("Asia/Ho_Chi_Minh");
        UUID stranger = createUser("Asia/Ho_Chi_Minh");
        befriend(learner, near);
        befriend(learner, top);
        record(learner, SessionSource.DAILY, UUID.randomUUID(), 3, 0, WED_VN_10, null);
        record(near, SessionSource.DAILY, UUID.randomUUID(), 1, 0, WED_VN_10, null);
        leaderboard.recompute();
        assertThat(overtakes(learner)).isEmpty();

        for (UUID u : List.of(near, stranger, top, top)) {
            record(u, SessionSource.DAILY, UUID.randomUUID(), 5, 0, WED_VN_10, null);
        }
        when(clock.now()).thenReturn(WED_VN_10.plusSeconds(900));
        leaderboard.recompute();
        assertThat(overtakes(learner)).containsExactly(top.toString());
        // near không phải bạn của top; near cũng vượt learner nhưng top nhiều sao hơn
        assertThat(overtakes(near)).isEmpty();
        assertThat(overtakes(top)).isEmpty();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM leaderboard_refresh WHERE period_start = DATE '2026-12-07'"
                + " AND computed_at = ?", Integer.class, java.sql.Timestamp.from(WED_VN_10.plusSeconds(900)))).isEqualTo(1);

        // Vượt lại rồi lại bị vượt trong ngày: không báo thêm; sang ngày thì báo
        record(learner, SessionSource.DAILY, UUID.randomUUID(), 5, 0, WED_VN_10, null);
        record(learner, SessionSource.DAILY, UUID.randomUUID(), 5, 0, WED_VN_10, null);
        leaderboard.recompute();
        record(top, SessionSource.DAILY, UUID.randomUUID(), 5, 0, WED_VN_10, null);
        leaderboard.recompute();
        assertThat(overtakes(learner)).hasSize(1);
        assertThat(overtakes(top)).containsExactly(learner.toString());
        record(learner, SessionSource.DAILY, UUID.randomUUID(), 5, 0, WED_VN_10, null);
        leaderboard.recompute();
        when(clock.now()).thenReturn(WED_VN_10.plus(java.time.Duration.ofDays(1)));
        record(top, SessionSource.DAILY, UUID.randomUUID(), 5, 0, WED_VN_10, null);
        leaderboard.recompute();
        assertThat(overtakes(learner)).hasSize(2);
    }

    private List<String> overtakes(UUID user) {
        return jdbc.queryForList("SELECT payload ->> 'fromUserId' FROM notification WHERE user_id = ?"
                + " AND type = 'friend_overtake' ORDER BY created_at", String.class, user);
    }

    @Test
    void recomputeIfDueRespectsInterval() {
        record(learner, SessionSource.DAILY, UUID.randomUUID(), 2, 0, WED_VN_10, null);
        leaderboard.recompute();
        assertThat(leaderboard.recomputeIfDue()).isFalse();
        when(clock.now()).thenReturn(WED_VN_10.plusSeconds(16 * 60));
        assertThat(leaderboard.recomputeIfDue()).isTrue();
    }

    @Test
    void badgesMilestonesAndFeaturedBadges() throws Exception {
        UUID lesson = createLockedTopicLesson(learner, 0, "available");
        Result r = record(learner, SessionSource.LESSON, UUID.randomUUID(), 5, 5, WED_VN_10, lesson);
        UUID firstSteps = jdbc.queryForObject("SELECT badge_id FROM badge WHERE category = 'first_steps' AND tier = 1",
                UUID.class);
        assertThat(r.newBadgeIds()).containsExactly(firstSteps);
        when(clock.now()).thenReturn(WED_VN_10.plusSeconds(1));
        achievements.friendsCountChanged(learner, () -> 1);
        assertThat(achievements.finalTestPassed(learner, UUID.randomUUID(), WED_VN_10.plusSeconds(2))).hasSize(1);

        JsonNode pending = read(mvc.perform(as(get("/v1/milestones/pending"), learner)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(pending).hasSize(3);
        // Các milestone tạo cùng thời điểm nên thứ tự giữa chúng không xác định: tìm theo category
        JsonNode firstStepsMilestone = null;
        for (JsonNode m : pending) {
            if ("first_steps".equals(m.at("/payload/category").asText())) {
                firstStepsMilestone = m;
            }
        }
        assertThat(firstStepsMilestone).isNotNull();
        assertThat(firstStepsMilestone.path("kind").asText()).isEqualTo("badge");
        mvc.perform(as(post("/v1/milestones/seen"), learner).contentType(MediaType.APPLICATION_JSON)
                .content("{\"milestoneIds\":[\"" + firstStepsMilestone.path("milestoneId").asText() + "\"]}"))
                .andExpect(status().isNoContent());
        mvc.perform(as(get("/v1/milestones/pending"), learner)).andExpect(jsonPath("$.length()").value(2));

        mvc.perform(as(get("/v1/badges"), learner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(28))
                .andExpect(jsonPath("$[?(@.category == 'first_steps' && @.tier == 1)].progress")
                        .value(org.hamcrest.Matchers.contains(1)));

        UUID notEarned = jdbc.queryForObject("SELECT badge_id FROM badge WHERE category = 'streak' AND tier = 4",
                UUID.class);
        mvc.perform(as(put("/v1/profile/featured-badges"), learner).contentType(MediaType.APPLICATION_JSON)
                .content("{\"badgeIds\":[\"" + notEarned + "\"]}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("BADGE_NOT_EARNED"));
        mvc.perform(as(put("/v1/profile/featured-badges"), learner).contentType(MediaType.APPLICATION_JSON)
                .content("{\"badgeIds\":[\"" + firstSteps + "\"]}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.badgeIds[0]").value(firstSteps.toString()));
        String four = "[\"" + UUID.randomUUID() + "\",\"" + UUID.randomUUID() + "\",\"" + UUID.randomUUID() + "\",\""
                + UUID.randomUUID() + "\"]";
        mvc.perform(as(put("/v1/profile/featured-badges"), learner).contentType(MediaType.APPLICATION_JSON)
                .content("{\"badgeIds\":" + four + "}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));

        leaderboard.recompute();
        mvc.perform(as(get("/v1/leaderboard").param("scope", "friends").param("period", "all_time"), learner))
                .andExpect(jsonPath("$.me.featuredBadges[0].badgeId").value(firstSteps.toString()));
    }

    @Test
    void writingEventIsIdempotentAndBackfillReplaysOldData() {
        UUID submission = UUID.randomUUID();
        writingEvents.writingGraded(new WritingGraded(submission, learner, 4, WED_VN_10));
        writingEvents.writingGraded(new WritingGraded(submission, learner, 4, WED_VN_10));
        assertThat(starEvents(learner)).isEqualTo(4);

        // Dữ liệu cũ: bài graded và phiên nghe đã xong trước khi có adapter
        UUID old = createUser("Asia/Ho_Chi_Minh");
        jdbc.update("""
                INSERT INTO writing_submission (user_id, prompt_source, submitted_text, word_count, grading_status, stars_earned,
                    submitted_at, graded_at)
                VALUES (?, 'freeform', ?, 25, 'graded', 3, ?, ?)
                """, old, "word ".repeat(25), java.sql.Timestamp.from(WED_VN_10.minusSeconds(7200)),
                java.sql.Timestamp.from(WED_VN_10.minusSeconds(3600)));
        UUID clip = jdbc.queryForList("SELECT clip_id FROM listening_clip LIMIT 1", UUID.class).stream().findFirst()
                .orElse(null);
        if (clip != null) {
            for (int[] s : new int[][] {{3, 3}, {5, 2}}) {
                jdbc.update("""
                        INSERT INTO listening_session (user_id, clip_id, total_questions, correct_count, stars_earned,
                            started_at, completed_at)
                        VALUES (?, ?, 5, ?, ?, ?, ?)
                        """, old, clip, s[0], s[0], java.sql.Timestamp.from(WED_VN_10.minusSeconds(600 - s[0])),
                        java.sql.Timestamp.from(WED_VN_10.minusSeconds(500 - s[0])));
            }
        }
        writingBackfill.backfill();
        listeningBackfill.backfill();
        writingBackfill.backfill();
        listeningBackfill.backfill();
        assertThat(starEvents(old)).isEqualTo(clip == null ? 3 : 3 + 3 + 2);
    }

    // ---------------------------------------------------------------- helpers

    private static JsonNode read(String json) throws Exception {
        return JSON.readTree(json);
    }

    private static MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder request, UUID user) {
        return request.with(jwt().jwt(j -> j.subject(user.toString())));
    }

    private void befriend(UUID a, UUID b) {
        jdbc.update("INSERT INTO friendship (user_id, friend_id, status) VALUES (?, ?, 'accepted')", a, b);
    }

    private UUID createUser(String timezone) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES (?, ?, '{\"full_name\":\"Gamification IT\"}')",
                id, "gamification-" + id + "@example.test");
        jdbc.update("UPDATE users SET status = 'active', timezone = ? WHERE user_id = ?", timezone, id);
        return id;
    }

    private UUID createLockedTopicLesson(UUID user, int starsSinceLock, String status) {
        UUID topic = jdbc.queryForObject("INSERT INTO topic (cefr_level, name, order_index) VALUES ('C2', 'IT', ?) "
                + "RETURNING topic_id", UUID.class, 100_000 + ThreadLocalRandom.current().nextInt(1_000_000_000));
        UUID lesson = jdbc.queryForObject("INSERT INTO lesson (topic_id, order_index, new_word_count) VALUES (?, 1, 5) "
                + "RETURNING lesson_id", UUID.class, topic);
        jdbc.update("INSERT INTO topic_progress (user_id, topic_id, status, stars_earned_since_lock, locked_at) "
                + "VALUES (?, ?, ?, ?, CASE WHEN ? = 'locked' THEN now() END)", user, topic, status, starsSinceLock,
                status);
        return lesson;
    }
}
