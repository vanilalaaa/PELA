package com.pela.writing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.pela.support.PostgresIntegrationTest;
import com.pela.sync.application.port.in.PurgeSyncConflictsUseCase;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

/** Lô H: UC-10, UC-23, BR-29. */
@AutoConfigureMockMvc
class WritingDraftIT extends PostgresIntegrationTest {

    static final String DRAFTS = "/v1/practice/writing/drafts/";

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    PurgeSyncConflictsUseCase purge;

    @Autowired
    TransactionTemplate transactions;

    UUID learner;
    UUID other;

    @BeforeEach
    void setUp() {
        learner = user();
        other = user();
    }

    UUID user() {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", id, "wd-" + id + "@example.test");
        jdbc.update("UPDATE users SET status = 'active', cefr_level = 'B1' WHERE user_id = ?", id);
        return id;
    }

    ResultActions call(UUID as, MockHttpServletRequestBuilder r) throws Exception {
        return mvc.perform(r.with(jwt().jwt(j -> j.subject(as.toString()))));
    }

    ResultActions json(UUID as, MockHttpServletRequestBuilder r, String body) throws Exception {
        return call(as, r.contentType(MediaType.APPLICATION_JSON).content(body));
    }

    static String words(int n) {
        return "word ".repeat(n).strip();
    }

    @Test
    void freeformTitleAndExcerptAreStoredAndShownInHistory() throws Exception {
        UUID draft = UUID.randomUUID();
        String text = "One two three four five six seven eight nine " + words(20);
        json(learner, post("/v1/practice/writing/drafts"), "{\"draftId\":\"" + draft
                + "\",\"promptSource\":\"freeform\",\"title\":\"  My   trip \",\"text\":\"" + text + "\"}")
                .andExpect(status().isCreated()).andExpect(jsonPath("$.title").value("My trip"));
        // Không gửi title: giữ nguyên, không tính là thay đổi
        String same = "{\"text\":\"" + text + "\",\"baseUpdatedAt\":\"" + updatedAt(draft) + "\"}";
        json(learner, put(DRAFTS + draft), same).andExpect(jsonPath("$.title").value("My trip"))
                .andExpect(jsonPath("$.updatedAt").value(updatedAt(draft)));
        json(learner, put(DRAFTS + draft), same.replaceFirst("\\{", "{\"title\":\"" + "a".repeat(101) + "\","))
                .andExpect(status().isUnprocessableEntity());
        // Nộp không kèm title vẫn giữ tiêu đề của nháp
        json(learner, post("/v1/practice/writing/submissions"), "{\"submissionId\":\"" + draft
                + "\",\"promptSource\":\"freeform\",\"text\":\"" + text + "\"}").andExpect(status().isAccepted());
        call(learner, get("/v1/practice/writing/submissions/" + draft)).andExpect(jsonPath("$.title").value("My trip"));

        UUID untitled = UUID.randomUUID();
        json(learner, post("/v1/practice/writing/submissions"), "{\"submissionId\":\"" + untitled
                + "\",\"promptSource\":\"freeform\",\"text\":\"" + text + "\"}").andExpect(status().isAccepted());
        call(learner, get("/v1/practice/writing/history"))
                .andExpect(jsonPath("$.items[?(@.submissionId == '" + untitled + "')].title")
                        .value("One two three four five six seven eight"))
                .andExpect(jsonPath("$.items[?(@.submissionId == '" + untitled + "')].excerpt")
                        .value(text.substring(0, 140)))
                .andExpect(jsonPath("$.items[?(@.submissionId == '" + draft + "')].title").value("My trip"));
    }

    @Test
    void draftTitleCanBeCleared() throws Exception {
        UUID draft = UUID.randomUUID();
        json(learner, post("/v1/practice/writing/drafts"),
                "{\"draftId\":\"" + draft + "\",\"title\":\"T\",\"text\":\"abc\"}").andExpect(status().isCreated());
        json(learner, put(DRAFTS + draft), "{\"title\":\"\",\"text\":\"abc\",\"baseUpdatedAt\":\"" + updatedAt(draft)
                + "\"}").andExpect(status().isOk()).andExpect(jsonPath("$.title").doesNotExist());
    }

    @Test
    void createIsIdempotentUpdateListAndSubmitDraft() throws Exception {
        UUID draft = UUID.randomUUID();
        String body = "{\"draftId\":\"" + draft + "\",\"promptSource\":\"freeform\",\"text\":\"short start\"}";
        json(learner, post("/v1/practice/writing/drafts"), body).andExpect(status().isCreated())
                .andExpect(jsonPath("$.wordCount").value(2));
        json(learner, put("/v1/practice/writing/drafts/" + draft), edit(words(25), updatedAt(draft)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.wordCount").value(25));
        // Gửi lại POST không ghi đè bản đã sửa
        json(learner, post("/v1/practice/writing/drafts"), body).andExpect(status().isOk())
                .andExpect(jsonPath("$.wordCount").value(25));
        json(other, post("/v1/practice/writing/drafts"), body).andExpect(status().isConflict());
        json(other, put("/v1/practice/writing/drafts/" + draft), edit("x", updatedAt(draft)))
                .andExpect(status().isNotFound());
        call(learner, get("/v1/practice/writing/drafts")).andExpect(jsonPath("$.items.length()").value(1));
        call(learner, get("/v1/practice/writing/history")).andExpect(jsonPath("$.total").value(0));

        json(learner, post("/v1/practice/writing/submissions"), "{\"submissionId\":\"" + draft
                + "\",\"promptSource\":\"freeform\",\"text\":\"" + words(25) + "\"}")
                .andExpect(status().isAccepted());
        call(learner, get("/v1/practice/writing/drafts")).andExpect(jsonPath("$.items.length()").value(0));
        call(learner, get("/v1/practice/writing/history").param("limit", "10"))
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].submissionId").value(draft.toString()));
        json(learner, put("/v1/practice/writing/drafts/" + draft), edit("x", "2026-01-01T00:00:00Z"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("DRAFT_ALREADY_SUBMITTED"));
        call(learner, get("/v1/practice/writing/history").param("page", "0"))
                .andExpect(status().isUnprocessableEntity());
    }

    /** K31: máy B sửa từ bản cũ vẫn thắng, bản của máy A được giữ 30 ngày (DI-4). */
    @Test
    void staleUpdateOverwritesAndKeepsLosingVersion() throws Exception {
        UUID draft = newDraft("first");
        String base = updatedAt(draft);
        json(learner, put(DRAFTS + draft), edit("from device A", base)).andExpect(status().isOk())
                .andExpect(jsonPath("$.conflict").value(false)).andExpect(jsonPath("$.text").value("from device A"));
        assertThat(conflicts(draft)).isEmpty();

        json(learner, put(DRAFTS + draft), edit("from device B", base)).andExpect(status().isOk())
                .andExpect(jsonPath("$.conflict").value(true)).andExpect(jsonPath("$.draftId").value(draft.toString()))
                .andExpect(jsonPath("$.text").value("from device B"));
        assertThat(conflicts(draft)).singleElement().satisfies(c -> {
            assertThat(c).containsEntry("user_id", learner).containsEntry("entity_type", "writing_draft")
                    .containsEntry("text", "from device A").containsEntry("days", 30);
        });

        // Gửi lại do mất phản hồi: base vẫn cũ nhưng nội dung đã có, không phải xung đột
        json(learner, put(DRAFTS + draft), edit("from device B", base)).andExpect(status().isOk())
                .andExpect(jsonPath("$.conflict").value(false));
        // Base chỉ tới mili giây (Date của JS) vẫn là bản mới nhất
        String millis = Instant.parse(updatedAt(draft)).truncatedTo(ChronoUnit.MILLIS).toString();
        json(learner, put(DRAFTS + draft), edit("third", millis)).andExpect(jsonPath("$.conflict").value(false));
        assertThat(conflicts(draft)).hasSize(1);

        json(learner, put(DRAFTS + draft), "{\"text\":\"x\"}").andExpect(status().isUnprocessableEntity());
    }

    /** Nộp khi hết lượt cũng ghi đè nháp, nên phải đổi updatedAt để máy khác phát hiện được. */
    @Test
    void quotaExceededSubmitChangesDraftVersion() throws Exception {
        UUID draft = newDraft("first");
        String base = updatedAt(draft);
        int limit = jdbc.queryForObject("SELECT value::text::int FROM system_setting WHERE setting_key = "
                + "'writing.daily_limit'", Integer.class);
        for (int i = 0; i < limit; i++) {
            jdbc.update("""
                    INSERT INTO writing_submission (submission_id, user_id, prompt_source, submitted_text, word_count,
                                                    grading_status, submitted_at)
                    VALUES (?, ?, 'freeform', 'x', 25, 'graded', now())
                    """, UUID.randomUUID(), learner);
        }
        json(learner, post("/v1/practice/writing/submissions"), "{\"submissionId\":\"" + draft
                + "\",\"promptSource\":\"freeform\",\"text\":\"" + words(25) + "\"}")
                .andExpect(status().isTooManyRequests());
        json(learner, put(DRAFTS + draft), edit("other device", base)).andExpect(status().isOk())
                .andExpect(jsonPath("$.conflict").value(true));
        assertThat(conflicts(draft)).singleElement().satisfies(c -> assertThat(c).containsEntry("text", words(25)));
    }

    /** K32. */
    @Test
    void deleteIsIdempotentAndRejectsSubmittedDraft() throws Exception {
        UUID draft = newDraft("to delete");
        call(other, delete(DRAFTS + draft)).andExpect(status().isNoContent());
        call(learner, get("/v1/practice/writing/drafts")).andExpect(jsonPath("$.items.length()").value(1));
        call(learner, delete(DRAFTS + draft)).andExpect(status().isNoContent());
        call(learner, delete(DRAFTS + draft)).andExpect(status().isNoContent());
        call(learner, get("/v1/practice/writing/drafts")).andExpect(jsonPath("$.items.length()").value(0));

        UUID submitted = newDraft("x");
        json(learner, post("/v1/practice/writing/submissions"), "{\"submissionId\":\"" + submitted
                + "\",\"promptSource\":\"freeform\",\"text\":\"" + words(25) + "\"}")
                .andExpect(status().isAccepted());
        call(learner, delete(DRAFTS + submitted)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("DRAFT_ALREADY_SUBMITTED"));
        call(learner, get("/v1/practice/writing/history")).andExpect(jsonPath("$.total").value(1));
    }

    /** API-91: máy khác xoá nháp giữa lúc đọc và lúc ghi của lần nộp. */
    @Test
    void draftDeletedWhileSubmittingIsAConflict() throws Exception {
        UUID draft = newDraft("deleted elsewhere");
        CompletableFuture<ResultActions> submitting = transactions.execute(tx -> {
            jdbc.update("DELETE FROM writing_submission WHERE submission_id = ?", draft);
            CompletableFuture<ResultActions> call = CompletableFuture.supplyAsync(() -> {
                try {
                    return json(learner, post("/v1/practice/writing/submissions"), "{\"submissionId\":\"" + draft
                            + "\",\"promptSource\":\"freeform\",\"text\":\"" + words(25) + "\"}");
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            });
            // Lần nộp đã đọc nháp và đang chờ khoá dòng mà lệnh xoá giữ
            awaitBlockedByThisTransaction();
            return call;
        });

        submitting.get(20, TimeUnit.SECONDS).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("DRAFT_DELETED"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM writing_submission WHERE submission_id = ?",
                Integer.class, draft)).isZero();
    }

    private void awaitBlockedByThisTransaction() {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(15);
        while (jdbc.queryForObject("SELECT count(*) FROM pg_stat_activity WHERE pg_backend_pid() = ANY(pg_blocking_pids(pid))",
                Integer.class) == 0) {
            assertThat(System.nanoTime()).as("submit never waited for the deleted row").isLessThan(deadline);
            try {
                Thread.sleep(20);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException(e);
            }
        }
    }

    /** Writing.History.List: xu hướng điểm và lỗi hay gặp không phụ thuộc trang, chỉ của người gọi. */
    @Test
    void historyHasScoreTrendAndTopIssues() throws Exception {
        UUID oldest = graded(learner, 50, 3);
        UUID middle = graded(learner, 60, 2);
        UUID newest = graded(learner, 70, 1);
        graded(other, 99, 1);
        issue(oldest, "grammar", "error");
        issue(middle, "grammar", "error");
        issue(middle, "spelling", "error");
        issue(newest, "style", "suggestion");
        for (String page : List.of("1", "2")) {
            call(learner, get("/v1/practice/writing/history").param("limit", "2").param("page", page))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(3))
                    .andExpect(jsonPath("$.scoreTrend[*].score").value(contains(60, 70)))
                    .andExpect(jsonPath("$.topIssueCategories[*].category").value(contains("grammar", "spelling")))
                    .andExpect(jsonPath("$.topIssueCategories[0].count").value(2));
        }
        call(user(), get("/v1/practice/writing/history")).andExpect(jsonPath("$.scoreTrend").isEmpty())
                .andExpect(jsonPath("$.topIssueCategories").isEmpty());
    }

    UUID graded(UUID owner, int score, int daysAgo) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO writing_submission (submission_id, user_id, prompt_source, submitted_text, word_count,
                                                grading_status, score, submitted_at, graded_at)
                VALUES (?, ?, 'freeform', 'x', 25, 'graded', ?, now() - make_interval(days => ?),
                        now() - make_interval(days => ?))
                """, id, owner, score, daysAgo, daysAgo);
        return id;
    }

    void issue(UUID submission, String category, String severity) {
        jdbc.update("""
                INSERT INTO writing_issue (submission_id, sentence_index, start_offset, end_offset, original, suggestion,
                                           category, severity, explanation_vi)
                VALUES (?, 0, 0, 1, 'x', 'y', ?, ?, 'z')
                """, submission, category, severity);
    }

    /** DI-4. */
    @Test
    void purgeRemovesOnlyExpiredConflicts() {
        UUID expired = UUID.randomUUID();
        UUID kept = UUID.randomUUID();
        for (Object[] row : new Object[][] {{expired, "-1"}, {kept, "1"}}) {
            jdbc.update("""
                    INSERT INTO sync_conflict (user_id, entity_type, entity_id, losing_payload, expires_at)
                    VALUES (?, 'writing_draft', ?, '{}', now() + (? || ' days')::interval)
                    """, learner, row[0], row[1]);
        }
        purge.purgeExpired();
        assertThat(conflicts(expired)).isEmpty();
        assertThat(conflicts(kept)).hasSize(1);
    }

    UUID newDraft(String text) throws Exception {
        UUID draft = UUID.randomUUID();
        json(learner, post("/v1/practice/writing/drafts"), "{\"draftId\":\"" + draft + "\",\"text\":\"" + text + "\"}")
                .andExpect(status().isCreated());
        return draft;
    }

    /** updatedAt đúng như API trả cho chủ nháp. */
    String updatedAt(UUID draft) throws Exception {
        String body = call(learner, get("/v1/practice/writing/drafts")).andReturn().getResponse().getContentAsString();
        List<String> found = JsonPath.read(body, "$.items[?(@.draftId == '" + draft + "')].updatedAt");
        return found.getFirst();
    }

    static String edit(String text, String baseUpdatedAt) {
        return "{\"text\":\"" + text + "\",\"baseUpdatedAt\":\"" + baseUpdatedAt + "\"}";
    }

    List<Map<String, Object>> conflicts(UUID draft) {
        return jdbc.queryForList("""
                SELECT user_id, entity_type, losing_payload->>'text' AS text,
                       extract(day FROM expires_at - resolved_at)::int AS days
                FROM sync_conflict WHERE entity_id = ?
                """, draft);
    }

    @Test
    void dismissSuggestion() throws Exception {
        UUID submission = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO writing_submission (submission_id, user_id, prompt_source, submitted_text, word_count,
                                                grading_status, submitted_at)
                VALUES (?, ?, 'freeform', 'x', 25, 'graded', now())
                """, submission, learner);
        UUID s1 = UUID.randomUUID();
        UUID s2 = UUID.randomUUID();
        for (Object[] row : new Object[][] {{s1, "suggested", "advice"}, {s2, "added", "advise"}}) {
            jdbc.update("""
                    INSERT INTO writing_vocab_suggestion (suggestion_id, submission_id, user_id, learner_form, word,
                                                          reason, meaning_vi, status)
                    VALUES (?, ?, ?, 'advices', ?, 'wrong_form', 'lời khuyên', ?)
                    """, row[0], submission, learner, row[2], row[1]);
        }
        call(other, post("/v1/practice/writing/vocab-suggestions/" + s1 + "/dismiss")).andExpect(status().isNotFound());
        call(learner, post("/v1/practice/writing/vocab-suggestions/" + s1 + "/dismiss")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("dismissed"));
        call(learner, post("/v1/practice/writing/vocab-suggestions/" + s1 + "/dismiss")).andExpect(status().isOk());
        call(learner, post("/v1/practice/writing/vocab-suggestions/" + s2 + "/dismiss"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("SUGGESTION_ALREADY_ADDED"));
    }
}
