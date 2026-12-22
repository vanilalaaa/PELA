package com.pela.srs;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pela.shared.application.port.out.ClockPort;
import com.pela.srs.application.port.in.ApplyReviewAnswersUseCase;
import com.pela.srs.application.port.in.ApplyReviewAnswersUseCase.ApplyResult;
import com.pela.srs.application.port.in.ApplyReviewAnswersUseCase.ReviewAnswer;
import com.pela.srs.application.port.in.GraduateTopicVocabularyUseCase;
import com.pela.srs.application.port.in.GraduateTopicVocabularyUseCase.GraduationResult;
import com.pela.srs.application.port.in.PromoteMisusedWordsUseCase;
import com.pela.support.PostgresIntegrationTest;
import java.math.BigDecimal;
import java.sql.Date;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** SM2.DueList, SM2.Update, BR-9, BR-20 với PostgreSQL thật. */
@AutoConfigureMockMvc
class ReviewCardIT extends PostgresIntegrationTest {

    /** 23:30 ngày 01/12 ở Việt Nam (UTC+7). */
    private static final Instant VN_2330 = Instant.parse("2026-12-01T16:30:00Z");
    /** 00:30 ngày 02/12 ở Việt Nam. */
    private static final Instant VN_0030 = Instant.parse("2026-12-01T17:30:00Z");
    private static final LocalDate DEC_1 = LocalDate.of(2026, 12, 1);

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    ApplyReviewAnswersUseCase applyAnswers;

    @Autowired
    GraduateTopicVocabularyUseCase graduation;

    @Autowired
    PromoteMisusedWordsUseCase promote;

    @MockitoBean
    ClockPort clock;

    private UUID learner;

    @BeforeEach
    void setUp() {
        when(clock.now()).thenReturn(VN_2330);
        learner = createLearner("Asia/Ho_Chi_Minh");
    }

    @Test
    void dueListOrdersByReinforcementThenWeakThenOverdueAndPages() throws Exception {
        UUID overdue5 = card(learner, word(), DEC_1.minusDays(5), true, 0, 0, false);
        UUID reinforce = card(learner, word(), DEC_1.minusDays(1), true, 3, 3, true);
        UUID weak = card(learner, word(), DEC_1.minusDays(3), true, 1, 1, false);
        UUID dueToday = card(learner, word(), DEC_1, true, 0, 0, false);
        card(learner, word(), DEC_1.plusDays(1), true, 0, 0, false);       // chưa đến hạn
        card(learner, word(), DEC_1.minusDays(9), false, 0, 0, false);     // ngoài pool (BR-3)
        card(createLearner("Asia/Ho_Chi_Minh"), word(), DEC_1.minusDays(9), true, 0, 0, false); // người khác (SEC-4)

        due(learner, "?page=1&limit=2").andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(4))
                .andExpect(jsonPath("$.today").value("2026-12-01"))
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].cardId").value(reinforce.toString()))
                .andExpect(jsonPath("$.items[0].needsReinforcement").value(true))
                .andExpect(jsonPath("$.items[1].cardId").value(weak.toString()))
                .andExpect(jsonPath("$.items[1].weak").value(true));
        due(learner, "?page=2&limit=2").andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(4))
                .andExpect(jsonPath("$.items[0].cardId").value(overdue5.toString()))
                .andExpect(jsonPath("$.items[0].daysOverdue").value(5))
                .andExpect(jsonPath("$.items[1].cardId").value(dueToday.toString()));
        due(learner, "").andExpect(jsonPath("$.limit").value(15)).andExpect(jsonPath("$.items.length()").value(4));
        due(learner, "?limit=101").andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
    }

    @Test
    void graduatedWeakWordWithoutReviewIsWeak() throws Exception {
        UUID vocab = word();
        jdbc.update("""
                INSERT INTO review_card (user_id, vocab_id, error_count, next_review_date, in_pool)
                VALUES (?, ?, 2, ?, false)
                """, learner, vocab, Date.valueOf(DEC_1));
        UUID topic = topicWith(List.of(vocab));
        graduation.graduate(learner, topic);
        due(learner, "").andExpect(jsonPath("$.items[0].weak").value(true))
                .andExpect(jsonPath("$.items[0].easinessFactor").value(2.18));
    }

    @Test
    void todayFollowsLearnerTimeZone() throws Exception {
        card(learner, word(), LocalDate.of(2026, 12, 2), true, 0, 0, false);
        UUID utcLearner = createLearner("UTC");
        card(utcLearner, word(), LocalDate.of(2026, 12, 2), true, 0, 0, false);

        // 23:30 ngày 01/12 ở Việt Nam: chưa tới 02/12.
        due(learner, "").andExpect(jsonPath("$.total").value(0)).andExpect(jsonPath("$.today").value("2026-12-01"));
        // 00:30 ngày 02/12 ở Việt Nam (UTC vẫn là 01/12) → đến hạn với learner VN, chưa với learner UTC.
        when(clock.now()).thenReturn(VN_0030);
        due(learner, "").andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.today").value("2026-12-02"));
        due(utcLearner, "").andExpect(jsonPath("$.total").value(0)).andExpect(jsonPath("$.today").value("2026-12-01"));
    }

    @Test
    void reviewBatchUpdatesSm2FieldsAndErrorCount() {
        UUID vocab = word();
        UUID cardId = card(learner, vocab, DEC_1, true, 0, 0, false);
        List<ReviewAnswer> batch = List.of(
                new ReviewAnswer(vocab, true, VN_2330.minusSeconds(30)),
                new ReviewAnswer(vocab, false, VN_2330.minusSeconds(60)));

        assertThat(applyAnswers.apply(learner, UUID.randomUUID(), batch)).isEqualTo(new ApplyResult(2, 0));

        Map<String, Object> row = jdbc.queryForMap("SELECT * FROM review_card WHERE card_id = ?", cardId);
        assertThat((BigDecimal) row.get("easiness_factor")).isEqualByComparingTo("2.28");
        assertThat(row.get("repetition_count")).isEqualTo(1);
        assertThat(row.get("interval_days")).isEqualTo(1);
        assertThat(row.get("error_count")).isEqualTo(1);
        assertThat(row.get("consecutive_incorrect_count")).isEqualTo(0);
        assertThat(row.get("status")).isEqualTo("review");
        assertThat(row.get("next_review_date").toString()).isEqualTo("2026-12-02");
        assertThat(row.get("last_reviewed_at")).isNotNull();
        // AS-14: thẻ ở trạng thái review được tính là từ đã học
        assertThat(wordsMastered()).isEqualTo(1);
        applyAnswers.apply(learner, UUID.randomUUID(), List.of(new ReviewAnswer(vocab, false, VN_2330)));
        assertThat(wordsMastered()).isZero();
    }

    private Integer wordsMastered() {
        return jdbc.queryForObject("SELECT words_mastered FROM user_stats WHERE user_id = ?", Integer.class, learner);
    }

    @Test
    void graduationWeakLabelClearsAfterFirstCorrectReview() throws Exception {
        UUID vocab = word();
        jdbc.update("INSERT INTO review_card (user_id, vocab_id, error_count, in_pool) VALUES (?, ?, 2, false)",
                learner, vocab);
        graduation.graduate(learner, topicWith(List.of(vocab)));
        due(learner, "").andExpect(jsonPath("$.items[0].weak").value(true));

        applyAnswers.apply(learner, UUID.randomUUID(), List.of(new ReviewAnswer(vocab, true, VN_2330.minusSeconds(5))));
        jdbc.update("UPDATE review_card SET next_review_date = ? WHERE user_id = ? AND vocab_id = ?",
                Date.valueOf(DEC_1), learner, vocab);   // kéo về hạn hôm nay để xem nhãn
        due(learner, "").andExpect(jsonPath("$.items[0].weak").value(false))
                .andExpect(jsonPath("$.items[0].easinessFactor").value(2.28));

        applyAnswers.apply(learner, UUID.randomUUID(), List.of(new ReviewAnswer(vocab, false, VN_2330.minusSeconds(1))));
        jdbc.update("UPDATE review_card SET next_review_date = ? WHERE user_id = ? AND vocab_id = ?",
                Date.valueOf(DEC_1), learner, vocab);
        due(learner, "").andExpect(jsonPath("$.items[0].weak").value(true));
    }

    @Test
    void graduationAddsTopicWordsOnceWithWeakEf() {
        UUID practised = word();
        UUID clean = word();
        UUID alreadyPooled = word();
        jdbc.update("INSERT INTO review_card (user_id, vocab_id, error_count, in_pool) VALUES (?, ?, 2, false)",
                learner, practised);
        UUID pooledCard = card(learner, alreadyPooled, DEC_1.plusDays(20), true, 0, 0, false);
        UUID topic = topicWith(List.of(practised, clean, alreadyPooled));

        assertThat(graduation.graduate(learner, topic)).isEqualTo(new GraduationResult(2, 1, 1));
        assertThat(graduation.graduate(learner, topic)).isEqualTo(new GraduationResult(0, 0, 3));

        assertThat(jdbc.queryForObject("SELECT count(*) FROM review_card WHERE user_id = ? AND in_pool",
                Integer.class, learner)).isEqualTo(3);
        assertThat(ef(practised)).isEqualByComparingTo("2.18");
        assertThat(ef(clean)).isEqualByComparingTo("2.50");
        assertThat(jdbc.queryForObject("SELECT next_review_date FROM review_card WHERE card_id = ?", Date.class,
                pooledCard).toLocalDate()).isEqualTo(DEC_1.plusDays(20));
    }

    @Test
    void misusedWordBecomesDueToday() {
        UUID later = word();
        card(learner, later, DEC_1.plusDays(10), true, 2, 0, false);
        UUID fresh = word();

        promote.promote(learner, later);
        UUID freshCard = promote.promote(learner, fresh);

        assertThat(jdbc.queryForObject("SELECT next_review_date FROM review_card WHERE user_id = ? AND vocab_id = ?",
                Date.class, learner, later).toLocalDate()).isEqualTo(DEC_1);
        Map<String, Object> row = jdbc.queryForMap("SELECT * FROM review_card WHERE card_id = ?", freshCard);
        assertThat(row.get("origin")).isEqualTo("writing");
        assertThat(row.get("in_pool")).isEqualTo(true);
        assertThat(row.get("next_review_date").toString()).isEqualTo("2026-12-01");
    }

    private BigDecimal ef(UUID vocab) {
        return jdbc.queryForObject("SELECT easiness_factor FROM review_card WHERE user_id = ? AND vocab_id = ?",
                BigDecimal.class, learner, vocab);
    }

    private ResultActions due(UUID user, String query) throws Exception {
        return mvc.perform(get("/v1/review-cards/due" + query).with(jwt().jwt(j -> j.subject(user.toString()))));
    }

    private UUID createLearner(String timezone) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES (?, ?, '{\"full_name\":\"IT Srs\"}')",
                id, "srs-" + id + "@example.test");
        jdbc.update("UPDATE users SET timezone = ? WHERE user_id = ?", timezone, id);
        return id;
    }

    private UUID word() {
        return jdbc.queryForObject("INSERT INTO vocabulary (word, meaning) VALUES (?, 'nghĩa') RETURNING vocab_id",
                UUID.class, "srs-" + UUID.randomUUID());
    }

    private UUID card(UUID user, UUID vocab, LocalDate next, boolean inPool, int reps, int consecutiveIncorrect,
            boolean reinforce) {
        return jdbc.queryForObject("""
                INSERT INTO review_card (user_id, vocab_id, next_review_date, in_pool, repetition_count,
                                         consecutive_incorrect_count, needs_reinforcement, last_reviewed_at, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING card_id
                """, UUID.class, user, vocab, Date.valueOf(next), inPool, reps, consecutiveIncorrect, reinforce,
                reps + consecutiveIncorrect > 0 ? java.sql.Timestamp.from(VN_2330.minusSeconds(86_400)) : null,
                reps + consecutiveIncorrect > 0 ? "review" : "new");
    }

    private UUID topicWith(List<UUID> vocabIds) {
        UUID topic = jdbc.queryForObject("""
                INSERT INTO topic (cefr_level, name, order_index) VALUES ('C2', 'IT topic', ?) RETURNING topic_id
                """, UUID.class, ThreadLocalRandom.current().nextInt(100_000, Integer.MAX_VALUE));
        UUID lesson = jdbc.queryForObject(
                "INSERT INTO lesson (topic_id, order_index, new_word_count) VALUES (?, 1, ?) RETURNING lesson_id",
                UUID.class, topic, vocabIds.size());
        vocabIds.forEach(v -> jdbc.update("INSERT INTO lesson_vocab (lesson_id, vocab_id, is_new_word) VALUES (?, ?, true)",
                lesson, v));
        return topic;
    }
}
