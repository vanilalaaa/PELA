package com.pela.sync;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.pela.challenge.domain.ChallengePolicy;
import com.pela.challenge.domain.ChallengeType;
import com.pela.shared.domain.generator.GeneratedItem;
import com.pela.shared.domain.generator.Mulberry32;
import com.pela.shared.domain.generator.RuleBasedItemGenerator;
import com.pela.shared.domain.generator.TargetVocab;
import com.pela.shared.domain.generator.VocabEntry;
import com.pela.support.LearningContentFixture;
import com.pela.support.MutableClock;
import com.pela.support.PostgresIntegrationTest;
import com.pela.sync.application.port.in.PurgeSyncLogUseCase;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;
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
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/** UC-14, BR-5, BR-11, BR-13, BR-23, BR-36, K31, K36, K37 (ADR 0014) trên PostgreSQL thật. */
@AutoConfigureMockMvc
@Import(SyncIT.FixedClock.class)
class SyncIT extends PostgresIntegrationTest {

    static final ObjectMapper JSON = new ObjectMapper();
    /** Thứ Năm 03/12/2026 10:00 giờ Việt Nam. */
    static final Instant NOW = Instant.parse("2026-12-03T03:00:00Z");
    static final Duration DAY = Duration.ofDays(1);
    static final String PHONE = "phone";
    static UUID topic;
    static UUID lesson;
    /** 12 từ để sinh Challenge đủ cỡ. */
    static UUID challengeLesson;

    @TestConfiguration
    static class FixedClock {
        @Bean
        @Primary
        MutableClock syncTestClock() {
            return new MutableClock(NOW);
        }
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    MutableClock clock;

    @Autowired
    PurgeSyncLogUseCase purge;

    UUID userId;

    @BeforeEach
    void setUp() {
        synchronized (SyncIT.class) {
            if (topic == null) {
                topic = LearningContentFixture.publishedTopic(jdbc, "C1", 8);
                lesson = jdbc.queryForObject("SELECT lesson_id FROM lesson WHERE topic_id = ?", UUID.class, topic);
                challengeLesson = LearningContentFixture.addLesson(jdbc, topic, 2, 12);
            }
        }
        clock.set(NOW);
        userId = createUser();
    }

    private UUID createUser() {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", id, "sync-" + id + "@example.test");
        jdbc.update("UPDATE users SET status = 'active', cefr_level = 'C1' WHERE user_id = ?", id);
        // Topic của test có thể không phải Topic đầu của cấp (các IT dùng chung DB)
        jdbc.update("INSERT INTO topic_progress (user_id, topic_id, status) VALUES (?, ?, 'available')", id, topic);
        return id;
    }

    private RequestPostProcessor me() {
        return jwt().jwt(j -> j.subject(userId.toString()));
    }

    // ---- push: tiện ích ----

    private static ObjectNode record(String kind, Object payload) {
        ObjectNode r = JSON.createObjectNode().put("id", UUID.randomUUID().toString()).put("kind", kind);
        r.set("payload", JSON.valueToTree(payload));
        return r;
    }

    private ResultActions send(String device, boolean hasMore, ObjectNode... records) throws Exception {
        ObjectNode body = JSON.createObjectNode().put("deviceId", device).put("hasMore", hasMore);
        ArrayNode list = body.putArray("records");
        for (ObjectNode r : records) {
            list.add(r);
        }
        return mvc.perform(post("/v1/sync/push").with(me()).contentType(MediaType.APPLICATION_JSON)
                .content(body.toString()));
    }

    private JsonNode push(ObjectNode... records) throws Exception {
        return pushFrom(PHONE, false, records);
    }

    private JsonNode pushFrom(String device, boolean hasMore, ObjectNode... records) throws Exception {
        return JSON.readTree(send(device, hasMore, records).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
    }

    private static void assertResult(JsonNode response, int index, String status, String code) {
        JsonNode r = response.get("results").get(index);
        assertThat(r.get("status").asText()).as(r.toString()).isEqualTo(status);
        assertThat(r.at("/error/code").asText("")).as(r.toString()).isEqualTo(code == null ? "" : code);
    }

    private static JsonNode outcome(JsonNode response, int index) {
        JsonNode r = response.get("results").get(index);
        assertThat(r.hasNonNull("outcome")).as(r.toString()).isTrue();
        return r.get("outcome");
    }

    private ObjectNode lessonRecord(UUID sessionId, Instant completedAt, int wrong) throws Exception {
        JsonNode content = JSON.readTree(mvc.perform(get("/v1/lessons/" + lesson).with(me()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        ObjectNode payload = JSON.createObjectNode().put("lessonId", lesson.toString())
                .put("sessionId", sessionId.toString()).put("completedAt", completedAt.toString())
                .put("starsEarned", 5).put("currentStreak", 99); // số liệu client gửi phải bị bỏ qua
        ArrayNode answers = payload.putArray("answers");
        int n = 0;
        for (JsonNode item : content.get("items")) {
            if (!"question".equals(item.get("kind").asText())) {
                continue;
            }
            JsonNode q = item.get("question");
            boolean ok = n++ >= wrong;
            for (int attempt = 1; attempt <= (ok ? 1 : 3); attempt++) {
                answers.addObject().put("questionId", q.get("questionId").asText()).put("attemptNo", attempt)
                        .put("answer", ok ? q.get("correctAnswer").asText() : "wrong");
            }
        }
        return record("lesson_answers", payload);
    }

    /** Phiên Challenge do app tự sinh lúc offline, sinh bằng cùng bộ sinh câu. */
    private ObjectNode offlineChallenge(Instant completedAt, int wrong) {
        return offlineChallenge(completedAt, wrong, challengeWords().subList(0, 10));
    }

    private List<VocabEntry> challengeWords() {
        return jdbc.query("""
                SELECT v.vocab_id, v.word, v.meaning, v.example_sentence, v.audio_url, v.topic, v.cefr_level
                FROM lesson_vocab lv JOIN vocabulary v USING (vocab_id) WHERE lv.lesson_id = ? ORDER BY v.vocab_id
                """, (rs, i) -> new VocabEntry(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                rs.getString(4), rs.getString(5), rs.getString(6), rs.getString(7)), challengeLesson);
    }

    private ObjectNode offlineChallenge(Instant completedAt, int wrong, List<VocabEntry> targets) {
        LocalDate date = LocalDate.ofInstant(completedAt, ZoneId.of("Asia/Ho_Chi_Minh"));
        ChallengeType type = ChallengePolicy.typeOn(date);
        int seed = ChallengePolicy.seed(userId, date, type);
        List<GeneratedItem> items = RuleBasedItemGenerator.generateItems(seed,
                targets.stream().map(w -> new TargetVocab(w, "new_vocab")).toList(), challengeWords());
        ObjectNode payload = JSON.createObjectNode()
                .put("sessionId", Mulberry32.deterministicQuestionId(seed, 0).toString())
                .put("completedAt", completedAt.toString());
        ArrayNode answers = payload.putArray("answers");
        ObjectNode session = payload.putObject("offlineSession").put("type", type.db())
                .put("challengeDate", date.toString());
        ArrayNode sessionItems = session.putArray("items");
        for (GeneratedItem item : items) {
            ObjectNode i = sessionItems.addObject().put("itemId", item.questionId().toString())
                    .put("position", item.position()).put("vocabId", item.vocabId().toString())
                    .put("type", item.type().code())
                    .put("direction", item.direction() == null ? null : item.direction().code())
                    .put("source", item.source()).put("prompt", item.prompt());
            i.set("options", JSON.valueToTree(item.options()));
            answers.addObject().put("itemId", item.questionId().toString())
                    .put("answer", item.position() <= wrong ? "wrong" : item.correctAnswer());
        }
        return record("challenge_answers", payload);
    }

    private static ObjectNode draft(UUID draftId, String text, String baseUpdatedAt) {
        return record("writing_draft", JSON.createObjectNode().put("draftId", draftId.toString())
                .put("promptSource", "freeform").put("text", text).put("baseUpdatedAt", baseUpdatedAt));
    }

    private static ObjectNode report(UUID reportId) {
        return record("app_report", Map.of("reportId", reportId, "category", "bug", "message", "Nut bam khong chay",
                "source", "settings"));
    }

    private int count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Integer.class, args);
    }

    // ---- push ----

    @Test
    void resendingABatchChangesNothing() throws Exception {
        ObjectNode[] batch = {lessonRecord(UUID.randomUUID(), NOW.minusSeconds(600), 2),
            offlineChallenge(NOW.minusSeconds(300), 0), draft(UUID.randomUUID(), "I live in Hanoi.", null),
            report(UUID.randomUUID())};
        JsonNode first = push(batch);
        assertThat(first.get("status").asText()).as(first.toString()).isEqualTo("success");
        assertThat(first.get("recordsSynced").asInt()).isEqualTo(4);
        // BR-23: server chấm 6/8 → 3 sao, không lấy 5 sao của client
        assertThat(outcome(first, 0).get("starsEarned").asInt()).isEqualTo(3);
        assertThat(outcome(first, 1).get("starsEarned").asInt()).isEqualTo(5);
        assertThat(outcome(first, 1).get("streakCounted").asBoolean()).isTrue();
        assertThat(outcome(first, 2).hasNonNull("updatedAt")).isTrue();
        assertThat(outcome(first, 2).has("starsEarned")).isFalse();
        assertThat(first.at("/canonical/starTotal").asInt()).isEqualTo(8);
        assertThat(first.at("/canonical/currentStreak").asInt()).isEqualTo(1);
        int cards = count("SELECT count(*) FROM review_card WHERE user_id = ?", userId);

        JsonNode again = push(batch);
        assertThat(again.get("status").asText()).isEqualTo("success");
        for (int i = 0; i < batch.length; i++) {
            assertResult(again, i, "duplicate", null);
        }
        assertThat(outcome(again, 0).get("starsEarned").asInt()).isEqualTo(3);
        assertThat(again.get("canonical")).isEqualTo(first.get("canonical"));
        assertThat(count("SELECT count(*) FROM review_card WHERE user_id = ?", userId)).isEqualTo(cards);
        assertThat(count("SELECT count(*) FROM star_event WHERE user_id = ?", userId)).isEqualTo(2);
        assertThat(count("SELECT count(*) FROM sync_conflict WHERE user_id = ?", userId)).isZero();
    }

    @Test
    void brokenRecordsDoNotBreakTheBatch() throws Exception {
        UUID draftId = UUID.randomUUID();
        JsonNode r = push(record("lesson_answers", Map.of("lessonId", "not-a-uuid")),
                record("settings", Map.of("theme", "dark")), record("writing_draft", Map.of("draftId", draftId)),
                record("listening_answers", Map.of("sessionId", UUID.randomUUID(), "clipId", UUID.randomUUID(),
                        "answers", List.of(Map.of("questionId", UUID.randomUUID(), "selectedAnswer", "A")))),
                draft(draftId, "Still saved.", null));
        assertThat(r.get("status").asText()).isEqualTo("partial");
        assertThat(r.get("recordsSynced").asInt()).isEqualTo(1);
        assertResult(r, 0, "rejected", "VALIDATION_FAILED");
        assertThat(r.at("/results/0/error/details/0/field").asText()).isEqualTo("lessonId");
        assertResult(r, 1, "rejected", "UNKNOWN_RECORD_KIND");
        assertResult(r, 2, "rejected", "VALIDATION_FAILED");
        assertThat(r.at("/results/3/status").asText()).isEqualTo("rejected");
        assertThat(r.at("/results/3/error/retryable").asBoolean()).isFalse();
        assertResult(r, 4, "accepted", null);
        assertThat(count("SELECT count(*) FROM writing_submission WHERE submission_id = ?", draftId)).isEqualTo(1);

        Map<String, Object> log = jdbc.queryForMap("SELECT * FROM sync_log WHERE user_id = ?", userId);
        assertThat(log).containsEntry("device_id", PHONE).containsEntry("status", "partial")
                .containsEntry("records_received", 5).containsEntry("records_synced", 1);
        assertThat(log.get("sync_completed_at")).isNotNull();
        assertThat(log.toString()).doesNotContain("Still saved");
    }

    @Test
    void malformedEnvelopeRejectsTheWholeBatch() throws Exception {
        ObjectNode[] tooMany = new ObjectNode[51];
        for (int i = 0; i < tooMany.length; i++) {
            tooMany[i] = report(UUID.randomUUID());
        }
        ObjectNode same = report(UUID.randomUUID());
        send(PHONE, false, tooMany).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        send(PHONE, false, same, same).andExpect(status().isUnprocessableEntity());
        send(" ", false, same).andExpect(status().isUnprocessableEntity());
        mvc.perform(post("/v1/sync/push").with(me()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"deviceId\":\"d\",\"records\":[]}")).andExpect(status().isUnprocessableEntity());
        mvc.perform(post("/v1/sync/push").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
        assertThat(count("SELECT count(*) FROM app_report WHERE user_id = ?", userId)).isZero();
        assertThat(count("SELECT count(*) FROM sync_log WHERE user_id = ?", userId)).isZero();
        assertThat(push().get("status").asText()).isEqualTo("success"); // lô rỗng
    }

    @Test
    void offlineDaysCountByTheDayTheyWereStudiedEvenOutOfOrder() throws Exception {
        // Làm thứ Ba, thứ Tư, thứ Năm khi offline; tới nơi theo thứ tự lộn xộn
        JsonNode r = push(offlineChallenge(NOW.minusSeconds(60), 0), offlineChallenge(NOW.minus(DAY.multipliedBy(2)), 0),
                offlineChallenge(NOW.minus(DAY), 0));
        assertThat(r.get("status").asText()).as(r.toString()).isEqualTo("success");
        assertThat(r.at("/canonical/currentStreak").asInt()).isEqualTo(3);
        assertThat(r.at("/canonical/longestStreak").asInt()).isEqualTo(3);
        assertThat(r.at("/canonical/lastActiveDate").asText()).isEqualTo("2026-12-03");
        assertThat(jdbc.queryForList("SELECT challenge_date::text FROM challenge_session WHERE user_id = ? "
                + "ORDER BY challenge_date", String.class, userId))
                .containsExactly("2026-12-01", "2026-12-02", "2026-12-03");
    }

    @Test
    void sessionsOutsideTheAcceptedWindowAreRejected() throws Exception {
        Instant old = NOW.minus(DAY.multipliedBy(3)).minusSeconds(1);
        JsonNode r = push(offlineChallenge(old, 0), lessonRecord(UUID.randomUUID(), old, 0),
                offlineChallenge(NOW.plus(Duration.ofMinutes(6)), 0));
        assertResult(r, 0, "rejected", "OFFLINE_SESSION_EXPIRED");
        assertResult(r, 1, "rejected", "OFFLINE_SESSION_EXPIRED");
        assertResult(r, 2, "rejected", "OFFLINE_SESSION_INVALID");
        assertThat(r.get("status").asText()).isEqualTo("failed");
        assertThat(r.at("/canonical/starTotal").asInt()).isZero();
        // Lệch giờ trong mức cho phép: nhận, ghi theo giờ server
        assertResult(push(offlineChallenge(NOW.plus(Duration.ofMinutes(4)), 0)), 0, "accepted", null);
        assertThat(jdbc.queryForObject("SELECT completed_at FROM challenge_session WHERE user_id = ?",
                Timestamp.class, userId).toInstant()).isEqualTo(NOW);
    }

    @Test
    void sessionOlderThanTheDeviceBaselineIsGradedButDoesNotExtendTheStreak() throws Exception {
        push(); // máy đã gửi hết lúc NOW
        clock.advance(DAY);
        JsonNode r = push(offlineChallenge(NOW.minus(DAY), 0), offlineChallenge(NOW.plus(Duration.ofHours(2)), 0));
        assertResult(r, 0, "accepted", null);
        assertThat(outcome(r, 0).get("streakCounted").asBoolean()).isFalse();
        assertThat(outcome(r, 0).get("starsAdded").asInt()).isEqualTo(5);
        assertThat(outcome(r, 1).get("streakCounted").asBoolean()).isTrue();
        assertThat(r.at("/canonical/currentStreak").asInt()).isEqualTo(1);
        assertThat(r.at("/canonical/starTotal").asInt()).isEqualTo(10);
        JsonNode reasons = JSON.readTree(jdbc.queryForObject(
                "SELECT streak_exclusions::text FROM sync_log WHERE sync_id = ?::uuid", String.class,
                r.get("syncId").asText()));
        assertThat(reasons).hasSize(1);
        assertThat(reasons.get(0).get("baseline").asText()).isEqualTo(NOW.toString());
    }

    @Test
    void baselineNeedsADrainedSuccessfulPushOfTheSameDevice() throws Exception {
        pushFrom(PHONE, true);                               // còn lô sau
        pushFrom(PHONE, false, record("unknown", Map.of())); // có bản ghi lỗi
        pushFrom("tablet", false);                           // máy khác
        clock.advance(Duration.ofHours(1));
        JsonNode r = push(offlineChallenge(NOW.minus(DAY), 0));
        assertThat(outcome(r, 0).get("streakCounted").asBoolean()).isTrue();
    }

    @Test
    void oneChallengePerDayAcrossDevices() throws Exception {
        JsonNode first = push(offlineChallenge(NOW.minusSeconds(600), 10));
        assertThat(outcome(first, 0).get("starsEarned").asInt()).isZero();
        JsonNode second = pushFrom("tablet", false, offlineChallenge(NOW.minusSeconds(60), 0));
        assertResult(second, 0, "duplicate", null);
        assertThat(outcome(second, 0).get("starsEarned").asInt()).isZero();
        assertThat(count("SELECT count(*) FROM challenge_session WHERE user_id = ?", userId)).isEqualTo(1);
    }

    @Test
    void offlineSessionReplacesTheUnfinishedOneOfThatDay() throws Exception {
        mvc.perform(get("/v1/challenge/daily").with(me())).andExpect(status().isOk());
        String storedItems = "SELECT count(*) FROM challenge_item i JOIN challenge_session s "
                + "ON i.challenge_id = s.challenge_id WHERE s.user_id = ?";
        int before = count(storedItems, userId);
        ObjectNode incomplete = offlineChallenge(NOW.minusSeconds(60), 0);
        ((ArrayNode) incomplete.at("/payload/answers")).remove(0);
        assertResult(push(incomplete), 0, "rejected", "CHALLENGE_INCOMPLETE");
        assertThat(count(storedItems, userId)).isEqualTo(before);

        JsonNode r = push(offlineChallenge(NOW.minusSeconds(60), 0));
        assertResult(r, 0, "accepted", null);
        assertThat(jdbc.queryForList("SELECT DISTINCT i.vocab_id FROM challenge_item i JOIN challenge_session s "
                + "ON i.challenge_id = s.challenge_id WHERE s.user_id = ?", UUID.class, userId))
                .containsExactlyInAnyOrderElementsOf(
                        challengeWords().subList(0, 10).stream().map(VocabEntry::vocabId).toList());
        assertThat(count("SELECT count(*) FROM challenge_session WHERE user_id = ? AND status = 'completed'", userId))
                .isEqualTo(1);
    }

    @Test
    void forgedOfflineSessionsAreRejected() throws Exception {
        ObjectNode wrongId = offlineChallenge(NOW.minusSeconds(60), 0);
        ((ObjectNode) wrongId.get("payload")).put("sessionId", UUID.randomUUID().toString());
        ObjectNode wrongDate = offlineChallenge(NOW.minusSeconds(60), 0);
        ((ObjectNode) wrongDate.at("/payload/offlineSession")).put("challengeDate", "2026-12-02");
        ObjectNode wrongItem = offlineChallenge(NOW.minusSeconds(60), 0);
        ((ObjectNode) wrongItem.at("/payload/offlineSession/items/0")).put("itemId", UUID.randomUUID().toString());
        // Từ riêng của learner khác (SEC-4)
        UUID foreign = UUID.randomUUID();
        jdbc.update("INSERT INTO vocabulary (vocab_id, word, meaning, source, owner_user_id) "
                + "VALUES (?, 'secretword', 'nghia', 'writing', ?)", foreign, createUser());
        ObjectNode wrongWord = offlineChallenge(NOW.minusSeconds(60), 0);
        ((ObjectNode) wrongWord.at("/payload/offlineSession/items/0")).put("vocabId", foreign.toString());
        ObjectNode unknown = offlineChallenge(NOW.minusSeconds(60), 0);
        ((ObjectNode) unknown.get("payload")).putNull("offlineSession");

        JsonNode r = push(wrongId, wrongDate, wrongItem, wrongWord, unknown);
        for (int i = 0; i < 4; i++) {
            assertResult(r, i, "rejected", "OFFLINE_SESSION_INVALID");
        }
        assertResult(r, 4, "rejected", "CHALLENGE_NOT_FOUND");
        assertThat(count("SELECT count(*) FROM challenge_session WHERE user_id = ?", userId)).isZero();
    }

    private void assertInvalidItems(ObjectNode challenge) throws Exception {
        JsonNode r = push(challenge);
        assertResult(r, 0, "rejected", "OFFLINE_SESSION_INVALID");
        assertThat(r.at("/results/0/error/details/field").asText()).isEqualTo("items");
        assertThat(r.at("/canonical/starTotal").asInt()).isZero();
        assertThat(r.at("/canonical/currentStreak").asInt()).isZero();
        assertThat(count("SELECT count(*) FROM challenge_session WHERE user_id = ?", userId)).isZero();
    }

    private static List<VocabEntry> twice(List<VocabEntry> words) {
        return Stream.concat(words.stream(), words.stream()).toList();
    }

    @Test
    void offlineDailyMustHaveTheRealSizeDistinctWordsAndContiguousPositions() throws Exception {
        Instant at = NOW.minusSeconds(60);
        List<VocabEntry> words = challengeWords();
        assertInvalidItems(offlineChallenge(at, 0, words.subList(0, 1)));   // 1 câu dễ để lấy 5 sao
        assertInvalidItems(offlineChallenge(at, 0, words.subList(0, 9)));   // dưới mức nhỏ nhất (10)
        assertInvalidItems(offlineChallenge(at, 0, twice(words.subList(0, 8)))); // trên mức lớn nhất (15)
        assertInvalidItems(offlineChallenge(at, 0, twice(words.subList(0, 5)))); // đủ 10 câu nhưng lặp từ

        ObjectNode gap = offlineChallenge(at, 0, words.subList(0, 11));
        ((ArrayNode) gap.at("/payload/offlineSession/items")).remove(4); // còn 10 câu, thiếu vị trí 5
        assertInvalidItems(gap);

        assertResult(push(offlineChallenge(at, 0, words)), 0, "accepted", null); // 12 câu: mức 10 phút
    }

    @Test
    void offlineWeeklyMayRepeatWordsOnlyWhenThereAreTooFew() throws Exception {
        clock.set(Instant.parse("2026-12-06T03:00:00Z")); // Chủ nhật
        Instant at = clock.now().minusSeconds(60);
        List<VocabEntry> words = challengeWords();
        assertInvalidItems(offlineChallenge(at, 0, words.subList(0, 1)));
        assertInvalidItems(offlineChallenge(at, 0, words));                        // 12 câu, chưa lặp đủ
        assertInvalidItems(offlineChallenge(at, 0, twice(words.subList(0, 9))));   // dưới 10 từ khác nhau (K9)
        assertInvalidItems(offlineChallenge(at, 0,
                Stream.concat(twice(words).stream(), words.stream().limit(2)).toList())); // có từ lặp 3 lần

        JsonNode r = push(offlineChallenge(at, 0, twice(words))); // 12 từ x 2 = 24 câu, như server sinh
        assertResult(r, 0, "accepted", null);
        assertThat(outcome(r, 0).get("starsEarned").asInt()).isEqualTo(6);
    }

    @Test
    void listeningSessionIsGradedOnce() throws Exception {
        UUID clip = clip("C1", "https://example.test/a.wav");
        UUID question = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO question_bank (question_id, clip_id, question_text, question_type, question_purpose, payload,
                                           topic, cefr_level, created_by)
                VALUES (?, ?, 'Where?', 'mcq', 'listening',
                        '{"options":["a","b","c","d"],"answer":"B","explanation":"vi"}', 'Travel', 'C1', ?)
                """, question, clip, userId);
        ObjectNode r = record("listening_answers", Map.of("sessionId", UUID.randomUUID(), "clipId", clip, "answers",
                List.of(Map.of("questionId", question, "selectedAnswer", "B"))));
        JsonNode first = push(r);
        assertResult(first, 0, "accepted", null);
        assertThat(outcome(first, 0).get("starsAdded").asInt()).isEqualTo(5);
        JsonNode again = push(r);
        assertResult(again, 0, "duplicate", null);
        assertThat(again.at("/canonical/starTotal").asInt()).isEqualTo(5);
    }

    @Test
    void twoDevicesEditingADraftKeepTheLosingVersion() throws Exception {
        UUID id = UUID.randomUUID();
        String base = outcome(push(draft(id, "First version.", null)), 0).get("updatedAt").asText();
        clock.advance(Duration.ofMinutes(1));
        assertResult(pushFrom(PHONE, false, draft(id, "Phone version.", base)), 0, "accepted", null);
        clock.advance(Duration.ofMinutes(1));
        JsonNode tablet = pushFrom("tablet", false, draft(id, "Tablet version.", base));
        assertResult(tablet, 0, "conflict", null);
        assertThat(jdbc.queryForObject("SELECT submitted_text FROM writing_submission WHERE submission_id = ?",
                String.class, id)).isEqualTo("Tablet version.");
        assertThat(jdbc.queryForObject("SELECT c::text FROM sync_conflict c WHERE user_id = ?", String.class, userId))
                .contains("Phone version.");
        assertThat(tablet.get("status").asText()).isEqualTo("success");

        ObjectNode delete = record("writing_draft_delete", Map.of("draftId", id));
        assertResult(push(delete), 0, "accepted", null);
        assertResult(push(delete), 0, "duplicate", null);
    }

    /** API-90, UC-14 E1: xoá từ bản cũ vẫn xoá, bản mới hơn của máy khác được giữ lại. */
    @Test
    void deletingADraftEditedElsewhereKeepsTheNewerVersion() throws Exception {
        UUID id = UUID.randomUUID();
        String base = outcome(push(draft(id, "First version.", null)), 0).get("updatedAt").asText();
        clock.advance(Duration.ofMinutes(1));
        assertResult(pushFrom("tablet", false, draft(id, "Tablet version.", base)), 0, "accepted", null);

        ObjectNode delete = record("writing_draft_delete", Map.of("draftId", id, "baseUpdatedAt", base));
        JsonNode deleted = push(delete);
        assertResult(deleted, 0, "conflict", null);
        assertThat(deleted.get("status").asText()).isEqualTo("success");
        assertThat(draftCount(id)).isZero();
        // Gửi lại do mất phản hồi: không lưu thêm bản nào
        assertResult(push(delete), 0, "duplicate", null);
        assertThat(jdbc.queryForList("SELECT losing_payload->>'text' FROM sync_conflict WHERE entity_id = ?",
                String.class, id)).containsExactly("Tablet version.");
    }

    /** Đã thấy bản mới nhất (JS chỉ giữ mili giây), hoặc client không gửi baseUpdatedAt: không phải xung đột. */
    @Test
    void deletingTheVersionSeenOrWithoutABaseIsNotAConflict() throws Exception {
        clock.set(NOW.plusNanos(123_456_000));
        UUID seen = UUID.randomUUID();
        String base = outcome(push(draft(seen, "Seen version.", null)), 0).get("updatedAt").asText();
        String millis = Instant.parse(base).truncatedTo(ChronoUnit.MILLIS).toString();
        assertThat(millis).isNotEqualTo(base);
        assertResult(push(record("writing_draft_delete", Map.of("draftId", seen, "baseUpdatedAt", millis))), 0,
                "accepted", null);
        UUID noBase = UUID.randomUUID();
        push(draft(noBase, "No base.", null));
        ObjectNode nullBase = record("writing_draft_delete", Map.of("draftId", noBase));
        ((ObjectNode) nullBase.get("payload")).putNull("baseUpdatedAt");
        assertResult(push(nullBase), 0, "accepted", null);
        assertThat(draftCount(seen) + draftCount(noBase)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM sync_conflict WHERE user_id = ?", Integer.class, userId))
                .isZero();
    }

    /** Nháp của người khác hoặc bài đã nộp: không xoá, không lưu xung đột. */
    @Test
    void deletingAnotherLearnersOrASubmittedDraftChangesNothing() throws Exception {
        String old = "2026-01-01T00:00:00Z";
        UUID id = UUID.randomUUID();
        push(draft(id, "word ".repeat(25).strip(), null));
        UUID owner = userId;
        userId = createUser();
        assertResult(push(record("writing_draft_delete", Map.of("draftId", id, "baseUpdatedAt", old))), 0,
                "duplicate", null);
        userId = owner;
        jdbc.update("UPDATE writing_submission SET grading_status = 'pending', submitted_at = now() "
                + "WHERE submission_id = ?", id);
        assertResult(push(record("writing_draft_delete", Map.of("draftId", id, "baseUpdatedAt", old))), 0,
                "rejected", "DRAFT_ALREADY_SUBMITTED");
        assertThat(draftCount(id)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM sync_conflict WHERE entity_id = ?", Integer.class, id))
                .isZero();
    }

    private int draftCount(UUID id) {
        return jdbc.queryForObject("SELECT count(*) FROM writing_submission WHERE submission_id = ?", Integer.class,
                id);
    }

    // ---- pull ----

    private JsonNode pull(String cursor, int limit) throws Exception {
        var request = get("/v1/sync/pull").param("limit", String.valueOf(limit)).with(me());
        if (cursor != null) {
            request.param("since", cursor);
        }
        return JSON.readTree(mvc.perform(request).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString());
    }

    /** Kéo hết mọi trang (các IT dùng chung DB nên số dòng của cấp không cố định). */
    private JsonNode pullAll(String cursor) throws Exception {
        JsonNode first = pull(cursor, 1000);
        JsonNode page = first;
        while (page.get("hasMore").asBoolean()) {
            page = pull(page.get("cursor").asText(), 1000);
            for (var table : page.get("changes").properties()) {
                for (String list : List.of("updated", "deleted")) {
                    ((ArrayNode) first.at("/changes/" + table.getKey() + "/" + list))
                            .addAll((ArrayNode) table.getValue().get(list));
                }
            }
        }
        return ((ObjectNode) first).set("cursor", page.get("cursor"));
    }

    private static Set<String> ids(JsonNode page, String table, String list) {
        Set<String> ids = new HashSet<>();
        page.at("/changes/" + table + "/" + list)
                .forEach(n -> ids.add(n.isTextual() ? n.asText() : n.get("id").asText()));
        return ids;
    }

    private UUID clip(String level, String audio) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO listening_clip (clip_id, topic, title, cefr_level, order_index, audio_url, transcript)
                VALUES (?, ?, 'Clip', ?, 1, ?, '[{"speaker":"A","en":"Hi","vi":"Chao"}]')
                """, id, "T" + id, level, audio);
        return id;
    }

    @Test
    void firstPullReturnsTheLevelContentAndOwnDataThenOnlyChanges() throws Exception {
        push(lessonRecord(UUID.randomUUID(), NOW, 1));
        UUID draftId = UUID.randomUUID();
        push(draft(draftId, "My draft.", null));
        UUID ready = clip("C1", "https://example.test/b.wav");
        UUID pending = clip("C1", "pending://x");
        UUID otherLevel = clip("A2", "https://example.test/c.wav");

        JsonNode full = pullAll(null);
        assertThat(full.get("reset").asBoolean()).isFalse();
        assertThat(full.get("changes")).hasSize(11);
        assertThat(ids(full, "topic", "updated")).contains(topic.toString());
        assertThat(ids(full, "lesson", "updated")).contains(lesson.toString());
        assertThat(ids(full, "lessonVocab", "updated")).anyMatch(id -> id.startsWith(lesson + ":"));
        assertThat(ids(full, "lessonProgress", "updated")).hasSize(1);
        assertThat(ids(full, "topicProgress", "updated")).contains(topic.toString());
        assertThat(ids(full, "reviewCard", "updated")).isNotEmpty();
        assertThat(ids(full, "listeningClip", "updated")).contains(ready.toString())
                .doesNotContain(pending.toString(), otherLevel.toString());
        assertThat(ids(full, "writingDraft", "updated")).containsExactly(draftId.toString());
        assertThat(full.at("/changes/writingDraft/updated/0/text").asText()).isEqualTo("My draft.");
        assertThat(full.at("/changes/streak/updated/0/lastActiveDate").asText()).isEqualTo("2026-12-03");
        assertThat(full.at("/changes/userStats/updated/0/lessonsCompleted").asInt()).isEqualTo(1);
        full.get("changes").forEach(t -> assertThat(t.get("deleted")).isEmpty());
        JsonNode values = full.at("/config/values");
        assertThat(values.get("efFloor").asDouble()).isEqualTo(1.3);
        assertThat(values.at("/starBands/0").has("minPct")).isTrue();
        assertThat(values.at("/starBands/0").has("stars")).isTrue();
        assertThat(values.get("generatorVersion").asInt()).isEqualTo(RuleBasedItemGenerator.GENERATOR_VERSION);

        JsonNode idle = pullAll(full.get("cursor").asText());
        assertThat(idle.get("config").isNull()).isTrue();
        assertThat(idle.get("reset").asBoolean()).isFalse();

        jdbc.update("UPDATE listening_clip SET status = 'retired' WHERE clip_id = ?", ready);
        push(record("writing_draft_delete", Map.of("draftId", draftId)), offlineChallenge(NOW, 0));
        JsonNode delta = pullAll(idle.get("cursor").asText());
        assertThat(ids(delta, "listeningClip", "deleted")).contains(ready.toString());
        assertThat(ids(delta, "writingDraft", "deleted")).containsExactly(draftId.toString());
        assertThat(ids(delta, "userStats", "updated")).containsExactly(userId.toString());
        assertThat(ids(delta, "topic", "updated")).doesNotContain(topic.toString());
        assertThat(delta.get("config").isNull()).isTrue();
    }

    /** API-88: Daily sinh offline phải dài bằng Daily online và dùng cùng luật thẻ yếu (BR-6). */
    @Test
    void configCarriesTheLearnersGoalAndIsSentAgainWhenItChanges() throws Exception {
        JsonNode first = pullAll(null);
        assertThat(first.at("/config/values").has("dailyGoalMinutes")).isTrue();
        assertThat(first.at("/config/values/dailyGoalMinutes").isNull()).isTrue();
        assertThat(first.at("/config/values/weakErrorCount").asInt()).isEqualTo(jdbc.queryForObject(
                "SELECT value::text::int FROM system_setting WHERE setting_key = 'srs.weak_error_count'", Integer.class));

        jdbc.update("INSERT INTO learner_profile (user_id, daily_goal_minutes) VALUES (?, 20)", userId);
        JsonNode changed = pullAll(first.get("cursor").asText());
        assertThat(changed.at("/config/values/dailyGoalMinutes").asInt()).isEqualTo(20);
        assertThat(changed.at("/config/version").asText()).isNotEqualTo(first.at("/config/version").asText());
        assertThat(changed.get("reset").asBoolean()).isFalse();

        assertThat(pullAll(changed.get("cursor").asText()).get("config").isNull()).isTrue();
    }

    @Test
    void pagingReturnsEveryRowOnceAndKeepsChangesMadeMeanwhile() throws Exception {
        push(lessonRecord(UUID.randomUUID(), NOW, 1));
        JsonNode all = pullAll(null);
        UUID draftId = UUID.randomUUID();
        Set<String> seen = new HashSet<>();
        int rows = 0;
        String cursor = null;
        JsonNode page;
        do {
            page = pull(cursor, 5);
            int inPage = 0;
            for (var table : page.get("changes").properties()) {
                for (JsonNode row : table.getValue().get("updated")) {
                    seen.add(table.getKey() + row.get("id").asText());
                    inPage++;
                }
            }
            rows += inPage;
            assertThat(inPage).isLessThanOrEqualTo(5);
            if (cursor == null) {
                assertThat(page.hasNonNull("config")).isTrue();
                push(draft(draftId, "Between pages.", null));
            } else {
                assertThat(page.get("config").isNull()).isTrue();
            }
            cursor = page.get("cursor").asText();
        } while (page.get("hasMore").asBoolean());
        assertThat(rows).isEqualTo(seen.size());
        for (String table : List.of("vocabulary", "topic", "lessonVocab", "reviewCard", "userStats")) {
            assertThat(ids(all, table, "updated")).as(table).isNotEmpty().allMatch(id -> seen.contains(table + id));
        }
        // Thay đổi xảy ra giữa hai trang không bị sót ở lần kéo sau
        assertThat(ids(pullAll(cursor), "writingDraft", "updated")).containsExactly(draftId.toString());
    }

    @Test
    void deletedContentLeavesATombstoneUntilPurged() throws Exception {
        UUID clip = clip("C1", "https://example.test/d.wav");
        String cursor = pullAll(null).get("cursor").asText();
        jdbc.update("DELETE FROM listening_clip WHERE clip_id = ?", clip);
        assertThat(ids(pullAll(cursor), "listeningClip", "deleted")).contains(clip.toString());

        Timestamp expired = Timestamp.from(NOW.minus(DAY.multipliedBy(91)));
        jdbc.update("UPDATE sync_tombstone SET deleted_at = ? WHERE entity_id = ?", expired, clip.toString());
        jdbc.update("INSERT INTO sync_log (user_id, device_id, sync_started_at, status) VALUES (?, 'old', ?, 'success')",
                userId, expired);
        push();
        assertThat(purge.purgeExpired()).isGreaterThanOrEqualTo(2);
        assertThat(count("SELECT count(*) FROM sync_tombstone WHERE entity_id = ?", clip.toString())).isZero();
        assertThat(count("SELECT count(*) FROM sync_log WHERE user_id = ?", userId)).isEqualTo(1);
        // Cursor cũ hơn thời gian giữ dấu xoá → kéo lại toàn bộ
        clock.advance(DAY.multipliedBy(91));
        assertThat(pull(cursor, 1000).get("reset").asBoolean()).isTrue();
    }

    @Test
    void unusableCursorsResetAndBadRequestsAreRejected() throws Exception {
        String cursor = pullAll(null).get("cursor").asText();
        JsonNode garbage = pull("not-a-cursor", 1000);
        assertThat(garbage.get("reset").asBoolean()).isTrue();
        assertThat(garbage.hasNonNull("config")).isTrue();
        jdbc.update("UPDATE users SET cefr_level = 'C2' WHERE user_id = ?", userId);
        JsonNode newLevel = pullAll(cursor);
        assertThat(newLevel.get("reset").asBoolean()).isTrue();
        assertThat(ids(newLevel, "topic", "updated")).doesNotContain(topic.toString());
        userId = createUser();
        assertThat(pull(cursor, 1000).get("reset").asBoolean()).isTrue();

        mvc.perform(get("/v1/sync/pull").param("limit", "0").with(me())).andExpect(status().isUnprocessableEntity());
        mvc.perform(get("/v1/sync/pull").param("since", "x".repeat(501)).with(me()))
                .andExpect(status().isUnprocessableEntity());
        jdbc.update("UPDATE users SET cefr_level = NULL WHERE user_id = ?", userId);
        mvc.perform(get("/v1/sync/pull").with(me())).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("ONBOARDING_INCOMPLETE"));
    }

    @Test
    void learnersNeverSeeEachOthersData() throws Exception {
        push(lessonRecord(UUID.randomUUID(), NOW, 1), draft(UUID.randomUUID(), "Private.", null));
        UUID word = UUID.randomUUID();
        jdbc.update("INSERT INTO vocabulary (vocab_id, word, meaning, source, owner_user_id) "
                + "VALUES (?, 'mineonly', 'nghia', 'writing', ?)", word, userId);
        String cursor = pullAll(null).get("cursor").asText();
        // Từ có trước, thẻ thêm sau: từ phải xuống máy cùng thẻ
        jdbc.update("INSERT INTO review_card (user_id, vocab_id, in_pool, next_review_date) "
                + "VALUES (?, ?, true, DATE '2026-12-03')", userId, word);
        assertThat(ids(pullAll(cursor), "vocabulary", "updated")).contains(word.toString());
        assertThat(ids(pullAll(null), "vocabulary", "updated")).contains(word.toString());

        userId = createUser();
        JsonNode other = pullAll(null);
        assertThat(ids(other, "vocabulary", "updated")).doesNotContain(word.toString());
        for (String table : List.of("lessonProgress", "reviewCard", "writingDraft")) {
            assertThat(ids(other, table, "updated")).as(table).isEmpty();
        }
    }
}
