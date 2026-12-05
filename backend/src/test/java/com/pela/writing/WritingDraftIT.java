package com.pela.writing;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pela.support.PostgresIntegrationTest;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Lô H: UC-10, UC-23, BR-29. */
@AutoConfigureMockMvc
class WritingDraftIT extends PostgresIntegrationTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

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
    void createIsIdempotentUpdateListAndSubmitDraft() throws Exception {
        UUID draft = UUID.randomUUID();
        String body = "{\"draftId\":\"" + draft + "\",\"promptSource\":\"freeform\",\"text\":\"short start\"}";
        json(learner, post("/v1/practice/writing/drafts"), body).andExpect(status().isCreated())
                .andExpect(jsonPath("$.wordCount").value(2));
        json(learner, put("/v1/practice/writing/drafts/" + draft), "{\"text\":\"" + words(25) + "\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.wordCount").value(25));
        // Gửi lại POST không ghi đè bản đã sửa
        json(learner, post("/v1/practice/writing/drafts"), body).andExpect(status().isOk())
                .andExpect(jsonPath("$.wordCount").value(25));
        json(other, post("/v1/practice/writing/drafts"), body).andExpect(status().isConflict());
        json(other, put("/v1/practice/writing/drafts/" + draft), "{\"text\":\"x\"}").andExpect(status().isNotFound());
        call(learner, get("/v1/practice/writing/drafts")).andExpect(jsonPath("$.items.length()").value(1));
        call(learner, get("/v1/practice/writing/history")).andExpect(jsonPath("$.total").value(0));

        json(learner, post("/v1/practice/writing/submissions"), "{\"submissionId\":\"" + draft
                + "\",\"promptSource\":\"freeform\",\"text\":\"" + words(25) + "\"}")
                .andExpect(status().isAccepted());
        call(learner, get("/v1/practice/writing/drafts")).andExpect(jsonPath("$.items.length()").value(0));
        call(learner, get("/v1/practice/writing/history").param("limit", "10"))
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].submissionId").value(draft.toString()));
        json(learner, put("/v1/practice/writing/drafts/" + draft), "{\"text\":\"x\"}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("DRAFT_ALREADY_SUBMITTED"));
        call(learner, get("/v1/practice/writing/history").param("page", "0"))
                .andExpect(status().isUnprocessableEntity());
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
