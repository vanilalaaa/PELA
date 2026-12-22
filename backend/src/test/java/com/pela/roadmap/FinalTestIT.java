package com.pela.roadmap;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.support.LearningContentFixture;
import com.pela.support.PostgresIntegrationTest;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** UC-07 / BR-20: Final Test trên hai Topic B1 dựng riêng cho test. */
@AutoConfigureMockMvc
class FinalTestIT extends PostgresIntegrationTest {

    static final ObjectMapper JSON = new ObjectMapper();
    static UUID topic1;
    static UUID topic2;

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    TransactionPort tx;

    UUID userId;

    @BeforeEach
    void setUp() {
        synchronized (FinalTestIT.class) {
            if (topic1 == null) {
                topic1 = LearningContentFixture.publishedTopic(jdbc, "B1", 22);
                topic2 = LearningContentFixture.publishedTopic(jdbc, "B1", 20);
            }
        }
        userId = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", userId, "ft-" + userId + "@example.test");
        jdbc.update("UPDATE users SET status = 'active', cefr_level = 'B1' WHERE user_id = ?", userId);
    }

    MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder r) {
        return r.with(jwt().jwt(j -> j.subject(userId.toString())));
    }

    void completeAllLessons(UUID topic) {
        jdbc.update("""
                INSERT INTO lesson_progress (user_id, lesson_id, status, stars_earned, completed_at)
                SELECT ?, lesson_id, 'completed', 3, now() FROM lesson WHERE topic_id = ?
                """, userId, topic);
        jdbc.update("INSERT INTO topic_progress (user_id, topic_id, status) VALUES (?, ?, 'in_progress') "
                + "ON CONFLICT DO NOTHING", userId, topic);
    }

    JsonNode start(UUID topic) throws Exception {
        return JSON.readTree(mvc.perform(as(post("/v1/topics/" + topic + "/final-test/start")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    String answers(UUID attemptId, int correct) throws Exception {
        JsonNode questions = JSON.readTree(jdbc.queryForObject(
                "SELECT questions::text FROM final_test_attempt WHERE attempt_id = ?", String.class, attemptId));
        StringBuilder sb = new StringBuilder("{\"answers\":[");
        for (int i = 0; i < questions.size(); i++) {
            JsonNode q = questions.get(i);
            sb.append(i == 0 ? "" : ",").append("{\"questionId\":\"").append(q.get("questionId").asText())
                    .append("\",\"answer\":").append(JSON.writeValueAsString(i < correct
                            ? q.get("correctAnswer").asText() : "nope")).append("}");
        }
        return sb.append("]}").toString();
    }

    JsonNode submit(UUID topic, UUID attemptId, int correct) throws Exception {
        return JSON.readTree(mvc.perform(as(post("/v1/topics/" + topic + "/final-test/" + attemptId + "/submit"))
                        .contentType(MediaType.APPLICATION_JSON).content(answers(attemptId, correct)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    @Test
    void lessonsMustBeCompletedFirst() throws Exception {
        mvc.perform(as(post("/v1/topics/" + topic1 + "/final-test/start"))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("LESSONS_INCOMPLETE"));
        mvc.perform(as(post("/v1/topics/" + topic2 + "/final-test/start"))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("TOPIC_LOCKED"));
    }

    @Test
    void passGraduatesVocabularyAndOpensNextTopicWithoutStars() throws Exception {
        completeAllLessons(topic1);
        JsonNode started = start(topic1);
        assertThat(started.get("questions").size()).isEqualTo(20);
        assertThat(started.get("questions").get(0).has("correctAnswer")).isFalse();
        UUID attemptId = UUID.fromString(started.get("attemptId").asText());
        assertThat(start(topic1).get("resumed").asBoolean()).isTrue();

        JsonNode result = submit(topic1, attemptId, 16);
        assertThat(result.get("passed").asBoolean()).isTrue();
        assertThat(result.get("topicStatus").asText()).isEqualTo("completed");
        assertThat(result.get("unlockedTopic").get("topicId").asText()).isEqualTo(topic2.toString());
        assertThat(result.get("wordsAddedToReview").asInt()).isEqualTo(22);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM review_card WHERE user_id = ? AND in_pool",
                Integer.class, userId)).isEqualTo(22);
        // BR-10: Final Test không cho Star
        assertThat(jdbc.queryForObject("SELECT COALESCE(sum(stars), 0) FROM star_event WHERE user_id = ?",
                Integer.class, userId)).isZero();
        mvc.perform(as(get("/v1/roadmap/" + topic2))).andExpect(jsonPath("$.status").value("available"));
        mvc.perform(as(post("/v1/topics/" + topic1 + "/final-test/start"))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("FINAL_TEST_PASSED"));
        // Gửi lại: kết quả cũ
        mvc.perform(as(post("/v1/topics/" + topic1 + "/final-test/" + attemptId + "/submit"))
                        .contentType(MediaType.APPLICATION_JSON).content(answers(attemptId, 0)))
                .andExpect(jsonPath("$.passed").value(true))
                .andExpect(jsonPath("$.correctCount").value(16));
    }

    @Test
    void listeningQuestionsCarryAudioAndOthersDoNot() throws Exception {
        jdbc.update("UPDATE vocabulary SET audio_url = 'https://cdn.example.test/' || vocab_id || '.mp3' WHERE vocab_id IN "
                + "(SELECT vocab_id FROM lesson_vocab JOIN lesson USING (lesson_id) WHERE topic_id = ?)", topic1);
        completeAllLessons(topic1);
        int listening = 0;
        for (JsonNode q : start(topic1).get("questions")) {
            boolean isListening = q.get("type").asText().equals("listen_choose");
            listening += isListening ? 1 : 0;
            assertThat(q.hasNonNull("audioUrl")).isEqualTo(isListening);
        }
        assertThat(listening).isPositive();
    }

    @Test
    void passPercentIsReturnedFromSettings() throws Exception {
        mvc.perform(as(get("/v1/roadmap/" + topic1))).andExpect(jsonPath("$.finalTest.passPercent").value(80.0));
        mvc.perform(as(get("/v1/topics/" + topic1 + "/final-test/attempts")))
                .andExpect(jsonPath("$.passPercent").value(80.0));
    }

    @Test
    void thirdFailLocksAndThirtyStarsGrantOneAttempt() throws Exception {
        completeAllLessons(topic1);
        for (int i = 1; i <= 3; i++) {
            UUID attemptId = UUID.fromString(start(topic1).get("attemptId").asText());
            JsonNode r = submit(topic1, attemptId, 10);
            assertThat(r.get("passed").asBoolean()).isFalse();
            assertThat(r.get("attemptNumber").asInt()).isEqualTo(i);
            assertThat(r.get("attemptsRemaining").asInt()).isEqualTo(3 - i);
            assertThat(r.get("recommendedLessons").size()).isPositive();
        }
        mvc.perform(as(post("/v1/topics/" + topic1 + "/final-test/start"))).andExpect(status().isLocked())
                .andExpect(jsonPath("$.error.code").value("FINAL_TEST_LOCKED"))
                .andExpect(jsonPath("$.error.details.starsRequiredToUnlock").value(30));
        mvc.perform(as(get("/v1/topics/" + topic1 + "/final-test/attempts")))
                .andExpect(jsonPath("$.attempts.length()").value(3))
                .andExpect(jsonPath("$.finalTestStatus").value("locked"))
                .andExpect(jsonPath("$.lockReason").value("final_test_failed"));

        // AS-5: đủ 30 sao (gamification gọi roadmap) -> mở đúng 1 lượt ở chu kỳ 2
        jdbc.update("UPDATE topic_progress SET status = 'in_progress', unlock_cycle = 2, stars_earned_since_lock = 0 "
                + "WHERE user_id = ? AND topic_id = ?", userId, topic1);
        JsonNode again = start(topic1);
        assertThat(again.get("unlockCycle").asInt()).isEqualTo(2);
        assertThat(again.get("attemptNumber").asInt()).isEqualTo(1);
        assertThat(again.get("attemptsAllowed").asInt()).isEqualTo(1);
        submit(topic1, UUID.fromString(again.get("attemptId").asText()), 0);
        assertThat(jdbc.queryForObject("SELECT status FROM topic_progress WHERE user_id = ? AND topic_id = ?",
                String.class, userId, topic1)).isEqualTo("locked");
    }

    /** Đánh dấu completed mọi Topic B1 đã phát hành (kể cả của test khác) trừ {@code except}. */
    void completeOtherB1Topics(UUID except) {
        jdbc.update("""
                INSERT INTO topic_progress (user_id, topic_id, status)
                SELECT ?, topic_id, 'completed' FROM topic
                WHERE cefr_level = 'B1' AND status = 'published' AND topic_id <> ?
                ON CONFLICT (user_id, topic_id) DO UPDATE SET status = 'completed'
                """, userId, except);
    }

    @Test
    void passingLastTopicOfLevelMovesLearnerUp() throws Exception {
        completeOtherB1Topics(topic2);
        completeAllLessons(topic2);
        UUID attemptId = UUID.fromString(start(topic2).get("attemptId").asText());
        JsonNode r = submit(topic2, attemptId, 20);
        assertThat(r.get("newLevel").asText()).isEqualTo("B2");
        assertThat(jdbc.queryForObject("SELECT cefr_level FROM users WHERE user_id = ?", String.class, userId))
                .isEqualTo("B2");
        assertThat(jdbc.queryForObject("SELECT status FROM level_progress WHERE user_id = ? AND cefr_level = 'B1'",
                String.class, userId)).isEqualTo("completed");
        assertThat(jdbc.queryForObject("SELECT status FROM level_progress WHERE user_id = ? AND cefr_level = 'B2'",
                String.class, userId)).isEqualTo("unlocked");
        // K6: thông báo level_completed
        assertThat(jdbc.queryForObject("SELECT payload ->> 'nextLevel' FROM notification WHERE user_id = ? "
                + "AND type = 'level_completed'", String.class, userId)).isEqualTo("B2");
    }

    @Test
    void levelCompletedNotificationWaitsForCommit() throws Exception {
        completeOtherB1Topics(topic2);
        completeAllLessons(topic2);
        UUID attemptId = UUID.fromString(start(topic2).get("attemptId").asText());
        int beforeCommit = tx.inTransaction(() -> {
            try {
                assertThat(submit(topic2, attemptId, 20).get("newLevel").asText()).isEqualTo("B2");
            } catch (Exception ex) {
                throw new IllegalStateException(ex);
            }
            return levelCompletedCount();
        });
        assertThat(beforeCommit).isZero();
        assertThat(levelCompletedCount()).isEqualTo(1);
    }

    int levelCompletedCount() {
        return jdbc.queryForObject("SELECT count(*) FROM notification WHERE user_id = ? AND type = 'level_completed'",
                Integer.class, userId);
    }

    @Test
    void levelStaysWhileAnyPublishedTopicIsUnfinished() throws Exception {
        // K6: Topic kế đã completed nhưng còn Topic đã phát hành khác (topic1) chưa xong → không lên cấp
        completeOtherB1Topics(topic2);
        jdbc.update("UPDATE topic_progress SET status = 'in_progress' WHERE user_id = ? AND topic_id = ?", userId,
                topic1);
        completeAllLessons(topic2);
        UUID attemptId = UUID.fromString(start(topic2).get("attemptId").asText());
        JsonNode r = submit(topic2, attemptId, 20);
        assertThat(r.get("passed").asBoolean()).isTrue();
        assertThat(r.get("newLevel").isNull()).isTrue();
        assertThat(jdbc.queryForObject("SELECT cefr_level FROM users WHERE user_id = ?", String.class, userId))
                .isEqualTo("B1");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM notification WHERE user_id = ? AND type = 'level_completed'",
                Integer.class, userId)).isZero();
    }
}
