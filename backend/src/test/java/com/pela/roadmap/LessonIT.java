package com.pela.roadmap;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.support.LearningContentFixture;
import com.pela.support.PostgresIntegrationTest;
import com.pela.support.RoundTripCounter;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** UC-06 Lesson: nội dung, nộp theo lô, BR-16/21/36, xem lại câu sai. */
@AutoConfigureMockMvc
@Import(RoundTripCounter.class)
class LessonIT extends PostgresIntegrationTest {

    static final ObjectMapper JSON = new ObjectMapper();
    static UUID topic;
    static UUID lesson1;
    static UUID lesson2;

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    RoundTripCounter roundTrips;

    UUID userId;

    @BeforeEach
    void setUp() {
        synchronized (LessonIT.class) {
            if (topic == null) {
                topic = LearningContentFixture.publishedTopic(jdbc, "C2", 8);
                lesson1 = jdbc.queryForObject("SELECT lesson_id FROM lesson WHERE topic_id = ?", UUID.class, topic);
                lesson2 = LearningContentFixture.addLesson(jdbc, topic, 2, 6);
            }
        }
        userId = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", userId, "ls-" + userId + "@example.test");
        jdbc.update("UPDATE users SET status = 'active', cefr_level = 'C2' WHERE user_id = ?", userId);
    }

    MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder r) {
        return r.with(jwt().jwt(j -> j.subject(userId.toString())));
    }

    JsonNode lesson(UUID id) throws Exception {
        return JSON.readTree(mvc.perform(as(get("/v1/lessons/" + id))).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
    }

    @Test
    void everyQuestionCarriesTheWordDataForItsExplanation() throws Exception {
        int questions = 0;
        for (UUID id : java.util.List.of(lesson1, lesson2)) { // lesson2 có cả câu ôn từ lesson1
            for (JsonNode item : lesson(id).get("items")) {
                if ("question".equals(item.get("kind").asText())) {
                    JsonNode q = item.get("question");
                    assertThat(q.at("/wordInfo/word").asText()).isEqualTo(jdbc.queryForObject(
                            "SELECT word FROM vocabulary WHERE vocab_id = ?::uuid", String.class, q.get("vocabId").asText()));
                    assertThat(q.at("/wordInfo/meaning").asText()).isNotBlank();
                    assertThat(q.get("wordInfo").has("exampleMeaning")).isTrue();
                    questions++;
                }
            }
        }
        assertThat(questions).isGreaterThan(8);
    }

    /** Trả lời đúng ngay lần đầu {@code correct} câu đầu; câu còn lại sai 3 lần liên tiếp. */
    String body(UUID sessionId, JsonNode lesson, int correct) throws Exception {
        StringBuilder sb = new StringBuilder("{\"sessionId\":\"" + sessionId + "\",\"answers\":[");
        int n = 0;
        boolean first = true;
        for (JsonNode item : lesson.get("items")) {
            if (!"question".equals(item.get("kind").asText())) {
                continue;
            }
            JsonNode q = item.get("question");
            int tries = n < correct ? 1 : 3;
            for (int t = 1; t <= tries; t++) {
                String answer = n < correct ? q.get("correctAnswer").asText() : "wrong-" + t;
                sb.append(first ? "" : ",").append("{\"questionId\":\"").append(q.get("questionId").asText())
                        .append("\",\"answer\":").append(JSON.writeValueAsString(answer))
                        .append(",\"attemptNo\":").append(t).append("}");
                first = false;
            }
            n++;
        }
        return sb.append("]}").toString();
    }

    @Test
    void contentInterleavesCardsAndQuestionsWithAnswersForOffline() throws Exception {
        JsonNode l = lesson(lesson1);
        assertThat(l.get("items").get(0).get("kind").asText()).isEqualTo("card");
        assertThat(l.get("items").get(1).get("question").get("correctAnswer").isTextual()).isTrue();
        assertThat(l.get("starBands").size()).isEqualTo(5);
        assertThat(l.get("maxIncorrectAttempts").asInt()).isEqualTo(3);
        // Lesson 2 có câu ôn từ Lesson 1 nhưng đang khoá
        mvc.perform(as(post("/v1/lessons/" + lesson2 + "/complete")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sessionId\":\"" + UUID.randomUUID() + "\",\"answers\":[]}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("LESSON_LOCKED"));
    }

    /** API-86: DB ở xa, nên số câu lệnh không được tăng theo số đáp án hay số từ sai. */
    @Test
    void submittingALessonTakesTheSameNumberOfStatementsForAnyNumberOfAnswers() throws Exception {
        JsonNode l = lesson(lesson1);
        int perfect = statementsToComplete(l, 8);
        jdbc.update("DELETE FROM users WHERE user_id = ?", userId);
        setUp();
        lesson(lesson1);
        int manyMistakes = statementsToComplete(l, 1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM answer_log WHERE user_id = ?", Integer.class, userId))
                .isEqualTo(1 + 7 * 3);
        assertThat(jdbc.queryForObject("SELECT sum(error_count) FROM review_card WHERE user_id = ?", Integer.class,
                userId)).isEqualTo(7);
        assertThat(manyMistakes).isLessThanOrEqualTo(perfect + 1);
    }

    private int statementsToComplete(JsonNode lesson, int correct) throws Exception {
        String body = body(UUID.randomUUID(), lesson, correct);
        roundTrips.reset();
        mvc.perform(as(post("/v1/lessons/" + lesson1 + "/complete")).contentType(MediaType.APPLICATION_JSON)
                .content(body)).andExpect(status().isOk());
        return roundTrips.count();
    }

    /**
     * API-86: cả lộ trình đọc bằng một câu lệnh, thêm một câu đọc cấp. Mức trần chừa đúng một câu để thêm được một lần đọc
     * cấu hình; đọc lặp theo từng Lesson (Topic mẫu có 2 bài) hay từng từ vẫn vượt trần.
     */
    @Test
    void roadmapReadsDoNotGrowWithTheNumberOfLessonsOrWords() throws Exception {
        mvc.perform(as(get("/v1/roadmap"))).andExpect(status().isOk()); // nạp cache cấu hình và trạng thái tài khoản
        roundTrips.reset();
        mvc.perform(as(get("/v1/roadmap"))).andExpect(status().isOk());
        assertThat(roundTrips.count()).isLessThanOrEqualTo(2 + 1);
        roundTrips.reset();
        mvc.perform(as(get("/v1/roadmap/" + topic))).andExpect(status().isOk());
        assertThat(roundTrips.count()).isLessThanOrEqualTo(2 + 1);
        roundTrips.reset();
        lesson(lesson1);
        assertThat(roundTrips.count()).isLessThanOrEqualTo(4 + 1); // cộng từ của bài + bài trước, và từ của Topic
    }

    @Test
    void completeGradesOnServerAndReplayAddsOnlyImprovement() throws Exception {
        JsonNode l = lesson(lesson1);
        int total = 0;
        for (JsonNode item : l.get("items")) {
            total += "question".equals(item.get("kind").asText()) ? 1 : 0;
        }
        UUID s1 = UUID.randomUUID();
        // 6/8 đúng lần đầu = 75% -> 3 sao; 2 câu sai 3 lần -> error_count
        mvc.perform(as(post("/v1/lessons/" + lesson1 + "/complete")).contentType(MediaType.APPLICATION_JSON)
                        .content(body(s1, l, total - 2)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correctCount").value(total - 2))
                .andExpect(jsonPath("$.totalCount").value(total))
                .andExpect(jsonPath("$.starsEarned").value(3))
                .andExpect(jsonPath("$.starsAdded").value(3))
                .andExpect(jsonPath("$.errorWordCount").value(2));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM review_card WHERE user_id = ? AND error_count = 1 "
                + "AND NOT in_pool", Integer.class, userId)).isEqualTo(2);
        // Gửi lại cùng phiên: không cộng lại
        mvc.perform(as(post("/v1/lessons/" + lesson1 + "/complete")).contentType(MediaType.APPLICATION_JSON)
                        .content(body(s1, l, total)))
                .andExpect(jsonPath("$.duplicate").value(true))
                .andExpect(jsonPath("$.starsEarned").value(3));
        assertThat(jdbc.queryForObject("SELECT star_total FROM user_stats WHERE user_id = ?", Integer.class, userId))
                .isEqualTo(3);

        // Làm lại đạt 5 sao: chỉ cộng 2 (BR-36)
        mvc.perform(as(post("/v1/lessons/" + lesson1 + "/complete")).contentType(MediaType.APPLICATION_JSON)
                        .content(body(UUID.randomUUID(), l, total)))
                .andExpect(jsonPath("$.starsEarned").value(5))
                .andExpect(jsonPath("$.previousBest").value(3))
                .andExpect(jsonPath("$.starsAdded").value(2));
        assertThat(jdbc.queryForObject("SELECT star_total FROM user_stats WHERE user_id = ?", Integer.class, userId))
                .isEqualTo(5);

        // Lesson 2 mở; Topic chuyển in_progress
        assertThat(lesson(lesson2).get("status").asText()).isEqualTo("not_started");
        assertThat(jdbc.queryForObject("SELECT status FROM topic_progress WHERE user_id = ? AND topic_id = ?",
                String.class, userId, topic)).isEqualTo("in_progress");
        // Xem lại câu sai của lần gần nhất (đúng hết)
        mvc.perform(as(get("/v1/lessons/" + lesson1 + "/review")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(0));
    }

    @Test
    void lateOfflineLessonIsAcceptedWithinLimitAndRejectedAfter() throws Exception {
        // K36: quá sync.offline_max_age_days → từ chối, không ghi gì; trong hạn → tính cho ngày làm
        JsonNode l = lesson(lesson1);
        java.time.Instant now = java.time.Instant.now();
        java.time.Instant expired = now.minus(java.time.Duration.ofDays(3)).minusSeconds(60);
        java.time.Instant late = now.minus(java.time.Duration.ofDays(3)).plusSeconds(600);
        UUID session = UUID.randomUUID();
        String body = body(session, l, 100);
        mvc.perform(as(post("/v1/lessons/" + lesson1 + "/complete")).contentType(MediaType.APPLICATION_JSON)
                        .content(completedAt(body, expired)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("OFFLINE_SESSION_EXPIRED"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM star_event WHERE user_id = ?", Integer.class, userId))
                .isZero();
        mvc.perform(as(post("/v1/lessons/" + lesson1 + "/complete")).contentType(MediaType.APPLICATION_JSON)
                        .content(completedAt(body, late)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.duplicate").value(false));
        assertThat(jdbc.queryForObject("SELECT earned_at FROM star_event WHERE user_id = ?", java.sql.Timestamp.class,
                userId).toInstant().getEpochSecond()).isEqualTo(late.getEpochSecond());
        // Gửi lại phiên đã nhận khi đã quá hạn vẫn trả kết quả cũ
        mvc.perform(as(post("/v1/lessons/" + lesson1 + "/complete")).contentType(MediaType.APPLICATION_JSON)
                        .content(completedAt(body, expired)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.duplicate").value(true));
    }

    @Test
    void lessonWithUnresolvedQuestionsIsNotCompleted() throws Exception {
        JsonNode l = lesson(lesson1);
        var node = (com.fasterxml.jackson.databind.node.ObjectNode) JSON.readTree(body(UUID.randomUUID(), l, 100));
        var oneMissing = node.deepCopy();
        ((com.fasterxml.jackson.databind.node.ArrayNode) oneMissing.get("answers")).remove(0);
        for (String content : java.util.List.of("{\"sessionId\":\"" + UUID.randomUUID() + "\",\"answers\":[]}",
                oneMissing.toString())) {
            mvc.perform(as(post("/v1/lessons/" + lesson1 + "/complete")).contentType(MediaType.APPLICATION_JSON)
                            .content(content))
                    .andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.error.code").value("LESSON_INCOMPLETE"));
        }
        // Không ghi gì: bài sau vẫn khoá, không có sao hay streak
        assertThat(lesson(lesson2).get("status").asText()).isEqualTo("locked");
        assertThat(jdbc.queryForObject("SELECT (SELECT count(*) FROM lesson_session WHERE user_id = ?)"
                + " + (SELECT count(*) FROM star_event WHERE user_id = ?)"
                + " + (SELECT count(*) FROM streak_day WHERE user_id = ?)", Integer.class, userId, userId, userId))
                .isZero();
    }

    @Test
    void resendAfterLessonContentChangedReturnsSavedResult() throws Exception {
        JsonNode before = lesson(lesson1);
        String sent = body(UUID.randomUUID(), before, 100);
        mvc.perform(as(post("/v1/lessons/" + lesson1 + "/complete")).contentType(MediaType.APPLICATION_JSON)
                .content(sent)).andExpect(status().isOk()).andExpect(jsonPath("$.starsAdded").value(5));
        UUID vocab = UUID.randomUUID();
        jdbc.update("INSERT INTO vocabulary (vocab_id, word, meaning, example_sentence, cefr_level) VALUES (?, ?, ?, ?, 'C2')",
                vocab, "lateword", "nghia lateword", "We add the lateword later.");
        jdbc.update("INSERT INTO lesson_vocab (lesson_id, vocab_id, is_new_word) VALUES (?, ?, true)", lesson1, vocab);
        try {
            // Bộ đáp án cũ không còn đủ cho nội dung mới...
            mvc.perform(as(post("/v1/lessons/" + lesson1 + "/complete")).contentType(MediaType.APPLICATION_JSON)
                            .content(body(UUID.randomUUID(), before, 100)))
                    .andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.error.code").value("LESSON_INCOMPLETE"));
            // ...nhưng outbox gửi lại phiên đã nhận vẫn được kết quả đã lưu
            mvc.perform(as(post("/v1/lessons/" + lesson1 + "/complete")).contentType(MediaType.APPLICATION_JSON)
                            .content(sent))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.duplicate").value(true))
                    .andExpect(jsonPath("$.starsEarned").value(5));
        } finally {
            jdbc.update("DELETE FROM lesson_vocab WHERE vocab_id = ?", vocab);
            jdbc.update("DELETE FROM vocabulary WHERE vocab_id = ?", vocab);
        }
    }

    @Test
    void parallelSessionsOfOneLessonAddStarsOnlyOnce() throws Exception {
        JsonNode l = lesson(lesson1);
        int sessions = 6;
        var start = new java.util.concurrent.CountDownLatch(1);
        try (var pool = java.util.concurrent.Executors.newFixedThreadPool(sessions)) {
            var calls = new java.util.ArrayList<java.util.concurrent.Future<Integer>>();
            for (int i = 0; i < sessions; i++) {
                String content = body(UUID.randomUUID(), l, 100);
                calls.add(pool.submit(() -> {
                    start.await();
                    return mvc.perform(as(post("/v1/lessons/" + lesson1 + "/complete"))
                            .contentType(MediaType.APPLICATION_JSON).content(content)).andReturn().getResponse().getStatus();
                }));
            }
            start.countDown();
            for (var call : calls) {
                assertThat(call.get()).isEqualTo(200);
            }
        }
        // BR-36: mọi phiên đều 5 sao nhưng chỉ phiên đầu được cộng
        assertThat(jdbc.queryForObject("SELECT star_total FROM user_stats WHERE user_id = ?", Integer.class, userId))
                .isEqualTo(5);
        assertThat(jdbc.queryForObject("SELECT sum(stars_added) FROM lesson_session WHERE user_id = ?", Integer.class,
                userId)).isEqualTo(5);
        assertThat(jdbc.queryForObject("SELECT sum(stars) FROM star_event WHERE user_id = ?", Integer.class, userId))
                .isEqualTo(5);
    }

    static String completedAt(String body, java.time.Instant at) {
        return body.replaceFirst("\\{", "{\"completedAt\":\"" + at + "\",");
    }

    @Test
    void progressIsSavedAndShownOnRoadmap() throws Exception {
        mvc.perform(as(put("/v1/lessons/" + lesson1 + "/progress")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"resumeState\":{\"passed\":3,\"total\":8,\"queue\":[]}}"))
                .andExpect(status().isNoContent());
        mvc.perform(as(get("/v1/roadmap/" + topic)))
                .andExpect(jsonPath("$.lessons[0].status").value("in_progress"))
                .andExpect(jsonPath("$.lessons[0].progressPassed").value(3));
        mvc.perform(as(get("/v1/lessons/" + lesson1 + "/review"))).andExpect(status().isNotFound());
    }
}
