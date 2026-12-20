package com.pela.challenge;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.support.LearningContentFixture;
import com.pela.support.MutableClock;
import com.pela.support.PostgresIntegrationTest;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** UC-08, UC-09, UC-21, UC-22 với đồng hồ cố định (Thứ Năm 03/12/2026, Chủ nhật 06/12/2026 giờ VN). */
@AutoConfigureMockMvc
@Import(ChallengeIT.FixedClock.class)
class ChallengeIT extends PostgresIntegrationTest {

    static final ObjectMapper JSON = new ObjectMapper();
    static final Instant THURSDAY = Instant.parse("2026-12-03T03:00:00Z");
    static final Instant SUNDAY = Instant.parse("2026-12-06T03:00:00Z");
    static UUID topic;

    @TestConfiguration
    static class FixedClock {
        @Bean
        @Primary
        MutableClock challengeTestClock() {
            return new MutableClock(THURSDAY);
        }
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    MutableClock clock;

    UUID userId;

    @BeforeEach
    void setUp() {
        synchronized (ChallengeIT.class) {
            if (topic == null) {
                topic = LearningContentFixture.publishedTopic(jdbc, "A1", 20);
            }
        }
        clock.set(THURSDAY);
        userId = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", userId, "ch-" + userId + "@example.test");
        jdbc.update("UPDATE users SET status = 'active', cefr_level = 'A1' WHERE user_id = ?", userId);
    }

    MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder r) {
        return r.with(jwt().jwt(j -> j.subject(userId.toString())));
    }

    JsonNode getJson(String url) throws Exception {
        return JSON.readTree(mvc.perform(as(get(url))).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
    }

    void putInPool(int count) {
        jdbc.update("""
                INSERT INTO review_card (user_id, vocab_id, in_pool, next_review_date, status)
                SELECT ?, lv.vocab_id, true, DATE '2026-12-01', 'review'
                FROM lesson_vocab lv JOIN lesson l ON l.lesson_id = lv.lesson_id
                WHERE l.topic_id = ? ORDER BY lv.vocab_id LIMIT ?
                """, userId, topic, count);
    }

    String answers(UUID sessionId, boolean allCorrect) throws Exception {
        StringBuilder sb = new StringBuilder("{\"answers\":[");
        var rows = jdbc.queryForList("SELECT item_id, question_payload::text AS q FROM challenge_item "
                + "WHERE challenge_id = ? ORDER BY position", sessionId);
        for (int i = 0; i < rows.size(); i++) {
            JsonNode q = JSON.readTree((String) rows.get(i).get("q"));
            String answer = allCorrect || i > 0 ? q.get("correctAnswer").asText() : "nope";
            sb.append(i == 0 ? "" : ",").append("{\"itemId\":\"").append(rows.get(i).get("item_id"))
                    .append("\",\"answer\":").append(JSON.writeValueAsString(answer)).append("}");
        }
        return sb.append("]}").toString();
    }

    @Test
    void dailyIsGeneratedOncePerLocalDayFromDueCardsAndNewWords() throws Exception {
        putInPool(4);
        JsonNode first = getJson("/v1/challenge/daily");
        assertThat(first.get("type").asText()).isEqualTo("daily");
        assertThat(first.get("challengeDate").asText()).isEqualTo("2026-12-03");
        assertThat(first.get("totalCount").asInt()).isEqualTo(10);
        assertThat(first.get("items").get(0).get("source").asText()).isEqualTo("due_review");
        assertThat(first.get("items").get(9).get("source").asText()).isEqualTo("new_vocab");
        // BR-5: gọi lại cùng ngày trả đúng phiên
        assertThat(getJson("/v1/challenge/daily").get("sessionId")).isEqualTo(first.get("sessionId"));
        mvc.perform(as(get("/v1/challenge/weekly"))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("WEEKLY_NOT_TODAY"))
                .andExpect(jsonPath("$.error.details.nextWeeklyDate").value("2026-12-06"));
    }

    @Test
    void completeRegradesUpdatesSm2AndRecordsStars() throws Exception {
        putInPool(4);
        JsonNode opened = getJson("/v1/challenge/daily");
        assertThat(opened.get("reviewWords").isNull()).isTrue();
        String wrongVocab = opened.at("/items/0/vocabId").asText();
        UUID sessionId = UUID.fromString(opened.get("sessionId").asText());
        mvc.perform(as(post("/v1/challenge/" + sessionId + "/complete")).contentType(MediaType.APPLICATION_JSON)
                        .content(answers(sessionId, false)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correctCount").value(9))
                .andExpect(jsonPath("$.totalCount").value(10))
                .andExpect(jsonPath("$.starsEarned").value(4))
                .andExpect(jsonPath("$.reviewCardsUpdated").value(4))
                .andExpect(jsonPath("$.reviewWords.length()").value(1))
                .andExpect(jsonPath("$.reviewWords[0].vocabId").value(wrongVocab))
                .andExpect(jsonPath("$.reviewWords[0].word").isNotEmpty())
                .andExpect(jsonPath("$.reviewWords[0].meaning").isNotEmpty())
                .andExpect(jsonPath("$.currentStreak").value(1));
        assertThat(jdbc.queryForObject("SELECT star_total FROM user_stats WHERE user_id = ?", Integer.class, userId))
                .isEqualTo(4);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM review_card WHERE user_id = ? AND in_pool "
                + "AND last_reviewed_at IS NOT NULL", Integer.class, userId)).isEqualTo(4);
        mvc.perform(as(post("/v1/challenge/" + sessionId + "/complete")).contentType(MediaType.APPLICATION_JSON)
                        .content(answers(sessionId, true)))
                // K10: nộp lại → 200 với kết quả đã lưu, không tính lại
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.alreadyCompleted").value(true))
                .andExpect(jsonPath("$.starsEarned").value(4))
                .andExpect(jsonPath("$.correctCount").value(9))
                .andExpect(jsonPath("$.reviewCardsUpdated").value(0))
                .andExpect(jsonPath("$.reviewWords[0].vocabId").value(wrongVocab))
                .andExpect(jsonPath("$.currentStreak").value(1));
        assertThat(jdbc.queryForObject("SELECT star_total FROM user_stats WHERE user_id = ?", Integer.class, userId))
                .isEqualTo(4);
        mvc.perform(as(get("/v1/challenge/daily")))
                .andExpect(jsonPath("$.status").value("completed"))
                .andExpect(jsonPath("$.correctCount").value(9))
                .andExpect(jsonPath("$.reviewWords.length()").value(1))
                .andExpect(jsonPath("$.reviewWords[0].vocabId").value(wrongVocab));
    }

    @Test
    void challengeWithUnansweredQuestionsIsNotCompleted() throws Exception {
        putInPool(4);
        UUID sessionId = UUID.fromString(getJson("/v1/challenge/daily").get("sessionId").asText());
        JsonNode full = JSON.readTree(answers(sessionId, true));
        var missingOne = (com.fasterxml.jackson.databind.node.ObjectNode) full.deepCopy();
        ((com.fasterxml.jackson.databind.node.ArrayNode) missingOne.get("answers")).remove(0);
        var blankOne = (com.fasterxml.jackson.databind.node.ObjectNode) full.deepCopy();
        ((com.fasterxml.jackson.databind.node.ObjectNode) blankOne.get("answers").get(0)).put("answer", " ");
        var nullOne = (com.fasterxml.jackson.databind.node.ObjectNode) full.deepCopy();
        ((com.fasterxml.jackson.databind.node.ObjectNode) nullOne.get("answers").get(0)).putNull("answer");

        var bodies = new java.util.LinkedHashMap<String, Integer>();
        bodies.put("{\"answers\":[]}", 10);
        bodies.put(missingOne.toString(), 1);
        bodies.put(blankOne.toString(), 1);
        bodies.put(nullOne.toString(), 1);
        for (var body : bodies.entrySet()) {
            mvc.perform(as(post("/v1/challenge/" + sessionId + "/complete")).contentType(MediaType.APPLICATION_JSON)
                            .content(body.getKey()))
                    .andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.error.code").value("CHALLENGE_INCOMPLETE"))
                    .andExpect(jsonPath("$.error.details.total").value(10))
                    .andExpect(jsonPath("$.error.details.unanswered").value(body.getValue()));
        }
        assertThat(jdbc.queryForObject("SELECT coalesce((SELECT star_total FROM user_stats WHERE user_id = ?), 0) "
                + "+ coalesce((SELECT current_streak FROM streak WHERE user_id = ?), 0)", Integer.class, userId,
                userId)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM review_card WHERE user_id = ? "
                + "AND last_reviewed_at IS NOT NULL", Integer.class, userId)).isZero();

        // Phiên vẫn mở: nộp đủ thì hoàn thành bình thường
        mvc.perform(as(post("/v1/challenge/" + sessionId + "/complete")).contentType(MediaType.APPLICATION_JSON)
                        .content(full.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.alreadyCompleted").value(false))
                .andExpect(jsonPath("$.starsEarned").value(5))
                .andExpect(jsonPath("$.currentStreak").value(1));
    }

    @Test
    void itemsCarryAnswerAndWordButServerStillGrades() throws Exception {
        putInPool(4);
        JsonNode opened = getJson("/v1/challenge/daily");
        UUID sessionId = UUID.fromString(opened.get("sessionId").asText());
        JsonNode first = opened.at("/items/0");
        UUID vocabId = UUID.fromString(first.get("vocabId").asText());
        jdbc.update("UPDATE vocabulary SET ipa = '/test/', part_of_speech = 'noun', example_meaning = 'Nghĩa câu' "
                + "WHERE vocab_id = ?", vocabId);
        JsonNode word = getJson("/v1/challenge/daily").at("/items/0/word");
        var row = jdbc.queryForMap("SELECT word, meaning, example_sentence FROM vocabulary WHERE vocab_id = ?", vocabId);
        assertThat(word.get("word").asText()).isEqualTo(row.get("word"));
        assertThat(word.get("meaning").asText()).isEqualTo(row.get("meaning"));
        assertThat(word.get("exampleSentence").asText(null)).isEqualTo(row.get("example_sentence"));
        assertThat(word.get("ipa").asText()).isEqualTo("/test/");
        assertThat(word.get("partOfSpeech").asText()).isEqualTo("noun");
        assertThat(word.get("exampleMeaning").asText()).isEqualTo("Nghĩa câu");

        // Đáp án trả về khớp cách server chấm; câu cố ý sai vẫn bị tính sai (BR-23)
        var body = JSON.createObjectNode();
        var answers = body.putArray("answers");
        for (JsonNode item : opened.get("items")) {
            boolean wrong = item.get("position").asInt() == 1;
            answers.addObject().put("itemId", item.get("itemId").asText())
                    .put("answer", wrong ? "nope" : item.get("correctAnswer").asText());
        }
        mvc.perform(as(post("/v1/challenge/" + sessionId + "/complete")).contentType(MediaType.APPLICATION_JSON)
                        .content(body.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correctCount").value(9))
                .andExpect(jsonPath("$.starsEarned").value(4));
    }

    void completeLessons() {
        jdbc.update("""
                INSERT INTO lesson_progress (user_id, lesson_id, status, stars_earned, completed_at)
                SELECT ?, lesson_id, 'completed', 3, now() FROM lesson WHERE topic_id = ?
                """, userId, topic);
    }

    @Test
    void sundayWithTooFewWordsServesDaily() throws Exception {
        // K9: 6 thẻ ôn, chưa học Lesson nào → dưới 10 từ → Chủ nhật này phát Daily
        clock.set(SUNDAY);
        putInPool(6);
        mvc.perform(as(get("/v1/practice/hub"))).andExpect(jsonPath("$.challenge.type").value("daily"));
        JsonNode viaWeekly = getJson("/v1/challenge/weekly");
        assertThat(viaWeekly.get("type").asText()).isEqualTo("daily");
        assertThat(viaWeekly.get("maxStars").asInt()).isEqualTo(5);
        // GET /challenge/daily hôm đó không trả WEEKLY_TODAY, cùng phiên
        assertThat(getJson("/v1/challenge/daily").get("sessionId")).isEqualTo(viaWeekly.get("sessionId"));
    }

    @Test
    void sundayWeeklyFillsWithLessonWordsAndGivesBonusStar() throws Exception {
        clock.set(SUNDAY);
        putInPool(6);
        completeLessons();
        mvc.perform(as(get("/v1/practice/hub"))).andExpect(jsonPath("$.challenge.type").value("weekly"));
        mvc.perform(as(get("/v1/challenge/daily"))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("WEEKLY_TODAY"));
        JsonNode weekly = getJson("/v1/challenge/weekly");
        assertThat(weekly.get("type").asText()).isEqualTo("weekly");
        assertThat(weekly.get("maxStars").asInt()).isEqualTo(6);
        // K9: sau thẻ ôn là từ đã học trong Lesson (nguồn new_vocab), không phải từ chưa học
        List<String> sources = new java.util.ArrayList<>();
        weekly.get("items").forEach(i -> sources.add(i.get("source").asText()));
        assertThat(sources).contains("new_vocab");
        UUID sessionId = UUID.fromString(weekly.get("sessionId").asText());
        mvc.perform(as(post("/v1/challenge/" + sessionId + "/complete")).contentType(MediaType.APPLICATION_JSON)
                        .content(answers(sessionId, true)))
                .andExpect(jsonPath("$.starsEarned").value(6))
                .andExpect(jsonPath("$.reviewWords").isEmpty())
                .andExpect(jsonPath("$.type").value("weekly"))
                .andExpect(jsonPath("$.alreadyCompleted").value(false));
    }

    @Test
    void otherLearnersSessionIsNotFound() throws Exception {
        mvc.perform(as(post("/v1/challenge/" + UUID.randomUUID() + "/complete")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"answers\":[]}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void hubAndHomeShowTodaysChallengeStatus() throws Exception {
        putInPool(4);
        mvc.perform(as(get("/v1/practice/hub")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.challenge.type").value("daily"))
                .andExpect(jsonPath("$.challenge.status").value("not_started"))
                .andExpect(jsonPath("$.challenge.questionCount").value(10))
                .andExpect(jsonPath("$.challenge.nextWeeklyDate").value("2026-12-06"))
                .andExpect(jsonPath("$.dueReviewCount").value(4));
        UUID sessionId = UUID.fromString(getJson("/v1/challenge/daily").get("sessionId").asText());
        mvc.perform(as(post("/v1/challenge/" + sessionId + "/complete")).contentType(MediaType.APPLICATION_JSON)
                        .content(answers(sessionId, true)))
                .andExpect(status().isOk());
        mvc.perform(as(get("/v1/home/summary")))
                .andExpect(jsonPath("$.challenge.status").value("completed"))
                .andExpect(jsonPath("$.challenge.starsEarned").value(5))
                .andExpect(jsonPath("$.challenge.answeredCount").value(10));
    }
}
