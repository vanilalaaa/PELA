package com.pela.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.startsWith;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pela.shared.application.port.out.EmbeddingPort;
import com.pela.shared.application.port.out.StoragePort;
import com.pela.support.PostgresIntegrationTest;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Lô G3: UC-18, UC-19, BR-25, BR-35. Embedding và Storage được mock. */
@AutoConfigureMockMvc
class QuestionBankAdminIT extends PostgresIntegrationTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    org.springframework.transaction.support.TransactionTemplate tx;

    @MockitoBean
    EmbeddingPort embedding;

    @MockitoBean
    StoragePort storage;

    UUID admin;
    String topic;

    @BeforeEach
    void setUp() {
        admin = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", admin, "qb-" + admin + "@example.test");
        jdbc.update("UPDATE users SET role = 'admin', status = 'active' WHERE user_id = ?", admin);
        topic = "QB-" + UUID.randomUUID().toString().substring(0, 8);
        float[] v = new float[768];
        v[3] = 1f;
        when(embedding.embed(anyString(), any())).thenReturn(v);
    }

    ResultActions call(MockHttpServletRequestBuilder r) throws Exception {
        return mvc.perform(r.with(jwt().jwt(j -> j.subject(admin.toString()))));
    }

    ResultActions json(MockHttpServletRequestBuilder r, String body) throws Exception {
        return call(r.contentType(MediaType.APPLICATION_JSON).content(body));
    }

    UUID prompt(String text) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO question_bank (question_id, question_text, question_type, question_purpose, payload, topic,
                                           cefr_level, embedding_vector, embedding_model, created_by)
                VALUES (?, ?, 'paragraph', 'writing_prompt', '{"min_words":50,"max_words":120}'::jsonb, ?, 'B1',
                        array_fill(0.1::real, ARRAY[768])::vector, 'old-model', ?)
                """, id, text, topic, admin);
        return id;
    }

    UUID cache(UUID template) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO rag_question_cache (cache_id, query_embedding, topic, cefr_level, generated_question,
                                                source_template_id, expires_at)
                VALUES (?, array_fill(0.1::real, ARRAY[768])::vector, ?, 'B1', '{}'::jsonb, ?, ?)
                """, id, topic, template, java.sql.Timestamp.from(Instant.now().plus(1, ChronoUnit.DAYS)));
        return id;
    }

    String cacheStatus(UUID id) {
        return jdbc.queryForObject("SELECT status FROM rag_question_cache WHERE cache_id = ?", String.class, id);
    }

    int logs(String action, UUID target) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM admin_action_log WHERE action_type = ? AND target_id = ?",
                Integer.class, action, target.toString());
        return n == null ? 0 : n;
    }

    @Test
    void listFiltersAndDetailOfWritingPrompt() throws Exception {
        UUID p = prompt("Describe your favourite place");
        prompt("Write about a holiday");
        call(get("/v1/admin/question-bank").param("topic", topic).param("q", "FAVOURITE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].itemId").value(p.toString()))
                .andExpect(jsonPath("$.items[0].skill").value("writing"));
        call(get("/v1/admin/question-bank").param("skill", "listening").param("topic", topic))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));
        call(get("/v1/admin/question-bank").param("skill", "speaking")).andExpect(status().isUnprocessableEntity());
        call(get("/v1/admin/question-bank/" + p)).andExpect(status().isOk())
                .andExpect(jsonPath("$.writing.minWords").value(50))
                .andExpect(jsonPath("$.writing.hasEmbedding").value(true));
        call(get("/v1/admin/question-bank/" + UUID.randomUUID())).andExpect(status().isNotFound());
    }

    private org.springframework.test.web.servlet.ResultMatcher order(Object... ids) {
        return jsonPath("$.items[*].itemId").value(org.hamcrest.Matchers.contains(
                java.util.Arrays.stream(ids).map(Object::toString).toArray(String[]::new)));
    }

    private MockHttpServletRequestBuilder bank(String skill, String sort) {
        return get("/v1/admin/question-bank").param("skill", skill).param("topic", topic).param("sort", sort);
    }

    @Test
    void writingListFiltersByTaskTypeAndSorts() throws Exception {
        UUID a = prompt("apple");
        UUID b = prompt("Banana");
        UUID c = prompt("cherry");
        jdbc.update("UPDATE question_bank SET question_type = 'essay', payload = '{\"min_words\":20}'::jsonb, cefr_level = 'A1',"
                + " created_at = now() - interval '2 days' WHERE question_id = ?", b);
        jdbc.update("UPDATE question_bank SET payload = '{}'::jsonb, question_type = 'email', cefr_level = 'C1',"
                + " created_at = now() - interval '1 day' WHERE question_id = ?", c);
        call(get("/v1/admin/question-bank").param("topic", topic)).andExpect(order(a, c, b));
        call(bank("writing", "title:asc")).andExpect(status().isOk()).andExpect(order(a, b, c))
                .andExpect(jsonPath("$.items[0].audioStatus").value(org.hamcrest.Matchers.nullValue()));
        call(bank("writing", "title:desc")).andExpect(order(c, b, a));
        call(bank("writing", "taskType:asc")).andExpect(order(c, b, a));
        call(bank("writing", "cefrLevel:asc")).andExpect(order(b, a, c));
        call(bank("writing", "createdAt:asc")).andExpect(order(b, c, a));
        // Giá trị trống luôn xếp cuối
        call(bank("writing", "minWords:asc")).andExpect(order(b, a, c));
        call(bank("writing", "minWords:desc")).andExpect(order(a, b, c));
        call(bank("writing", "topic:asc")).andExpect(jsonPath("$.items.length()").value(3));
        call(bank("writing", "title:asc").param("taskType", "essay")).andExpect(order(b))
                .andExpect(jsonPath("$.total").value(1));
        for (String sort : new String[] {"durationSec:asc", "title", "title:up", "question_text:asc"}) {
            call(bank("writing", sort)).andExpect(status().isUnprocessableEntity());
        }
        call(bank("writing", "title:asc").param("taskType", "mcq")).andExpect(status().isUnprocessableEntity());
    }

    private UUID clip(String title, String level, int order, String audio, Integer duration, int questions) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO listening_clip (clip_id, topic, title, cefr_level, order_index, audio_url, duration_sec,
                                            transcript, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, '[]'::jsonb, now() + make_interval(secs => ?))
                """, id, topic, title, level, order, audio, duration, order);
        for (int i = 0; i < questions; i++) {
            jdbc.update("""
                    INSERT INTO question_bank (question_id, clip_id, question_text, question_type, question_purpose,
                                               payload, topic, cefr_level, created_by)
                    VALUES (?, ?, 'Q', 'mcq', 'listening', '{"options":["a","b"],"answer":"a"}'::jsonb, ?, ?, ?)
                    """, UUID.randomUUID(), id, topic, level, admin);
        }
        return id;
    }

    @Test
    void listeningListReturnsDurationOrderAudioStatusAndSorts() throws Exception {
        UUID a = clip("alpha", "B1", 1, "b1/a.wav", 90, 1);
        UUID b = clip("Beta", "A2", 2, "pending://b", null, 3);
        UUID c = clip("gamma", "B1", 3, "b1/c.wav", 30, 2);
        call(bank("listening", "title:asc")).andExpect(status().isOk()).andExpect(order(a, b, c))
                .andExpect(jsonPath("$.items[0].durationSec").value(90))
                .andExpect(jsonPath("$.items[0].orderIndex").value(1))
                .andExpect(jsonPath("$.items[0].audioStatus").value("ready"))
                .andExpect(jsonPath("$.items[0].questionCount").value(1))
                .andExpect(jsonPath("$.items[1].durationSec").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.items[1].audioStatus").value("missing"));
        call(get("/v1/admin/question-bank").param("skill", "listening").param("topic", topic))
                .andExpect(order(c, b, a));
        call(bank("listening", "durationSec:asc")).andExpect(order(c, a, b));
        call(bank("listening", "durationSec:desc")).andExpect(order(a, c, b));
        call(bank("listening", "questionCount:desc")).andExpect(order(b, c, a));
        call(bank("listening", "orderIndex:desc")).andExpect(order(c, b, a));
        call(bank("listening", "createdAt:asc")).andExpect(order(a, b, c));
        call(bank("listening", "cefrLevel:asc")).andExpect(jsonPath("$.items[0].itemId").value(b.toString()));
        call(bank("listening", "topic:desc")).andExpect(jsonPath("$.items.length()").value(3));
        call(bank("listening", "minWords:asc")).andExpect(status().isUnprocessableEntity());
        call(bank("listening", "title:asc").param("taskType", "essay")).andExpect(status().isUnprocessableEntity());
    }

    @Test
    void editingTextReembedsAndExpiresCacheThenRetireExpiresCache() throws Exception {
        UUID p = prompt("Old text");
        UUID c1 = cache(p);
        json(patch("/v1/admin/question-bank/" + p), "{\"maxWords\":150}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.writing.maxWords").value(150))
                .andExpect(jsonPath("$.writing.minWords").value(50));
        assertThat(cacheStatus(c1)).isEqualTo("active");
        json(patch("/v1/admin/question-bank/" + p), "{\"text\":\"New text\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.writing.text").value("New text"));
        assertThat(cacheStatus(c1)).isEqualTo("expired");
        assertThat(jdbc.queryForObject("SELECT embedding_model FROM question_bank WHERE question_id = ?", String.class,
                p)).isNotEqualTo("old-model");
        assertThat(logs("question.update", p)).isEqualTo(2);
        json(patch("/v1/admin/question-bank/" + p), "{\"minWords\":200}").andExpect(status().isUnprocessableEntity());
        // Cùng luật với nhập và tạo đề: min phải nhỏ hơn max
        json(patch("/v1/admin/question-bank/" + p), "{\"minWords\":150}").andExpect(status().isUnprocessableEntity());

        UUID c2 = cache(p);
        call(post("/v1/admin/question-bank/" + p + "/retire")).andExpect(status().isOk())
                .andExpect(jsonPath("$.writing.status").value("retired"));
        assertThat(cacheStatus(c2)).isEqualTo("expired");
        assertThat(logs("question.retire", p)).isEqualTo(1);
        json(patch("/v1/admin/question-bank/" + p), "{\"text\":\"x\"}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("QUESTION_RETIRED"));
    }

    @Test
    void reprocessAndCancelImportJob() throws Exception {
        UUID job = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO import_job (job_id, kind, files, total_bytes, status, error, created_by)
                VALUES (?, 'listening_csv', '[{"path":"x.csv","bytes":10}]'::jsonb, 10, 'failed', 'bad', ?)
                """, job, admin);
        call(post("/v1/admin/imports/" + job + "/reprocess")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("queued"))
                .andExpect(jsonPath("$.attempts").value(1));
        call(post("/v1/admin/imports/" + job + "/reprocess")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("IMPORT_NOT_REPROCESSABLE"));
        call(post("/v1/admin/imports/" + job + "/cancel")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("cancelled"));
        call(post("/v1/admin/imports/" + job + "/cancel")).andExpect(status().isConflict());
        assertThat(logs("import.reprocess", job)).isEqualTo(1);
        assertThat(logs("import.cancel", job)).isEqualTo(1);
        call(post("/v1/admin/imports/" + UUID.randomUUID() + "/cancel")).andExpect(status().isNotFound());
    }

    @Test
    void signedUploadUrlValidatesTypeAndSize() throws Exception {
        UUID topicId = UUID.randomUUID();
        when(storage.signedUploadUrl(eq(StoragePort.VOCABULARY_MEDIA_BUCKET), startsWith(topicId + "/")))
                .thenReturn("https://storage.test/upload?token=t");
        when(storage.publicUrl(eq(StoragePort.VOCABULARY_MEDIA_BUCKET), startsWith(topicId + "/")))
                .thenReturn("https://storage.test/public/x.png");
        // C3 / ADR 0010: ảnh từ vựng vào bucket công khai vocabulary-media/{topicId}/{uuid}.{ext}
        json(post("/v1/admin/uploads"), "{\"purpose\":\"image\",\"topicId\":\"" + topicId
                + "\",\"filename\":\"../cat photo.png\",\"contentType\":\"image/png\",\"bytes\":1000}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bucket").value("vocabulary-media"))
                .andExpect(jsonPath("$.uploadUrl").value("https://storage.test/upload?token=t"))
                .andExpect(jsonPath("$.publicUrl").value("https://storage.test/public/x.png"))
                .andExpect(jsonPath("$.expiresAt").isNotEmpty())
                .andExpect(jsonPath("$.path").value(org.hamcrest.Matchers.matchesPattern(topicId + "/[0-9a-f-]{36}\\.png")));
        json(post("/v1/admin/uploads"),
                "{\"purpose\":\"image\",\"filename\":\"a.png\",\"contentType\":\"image/png\",\"bytes\":10}")
                .andExpect(status().isUnprocessableEntity());
        when(storage.signedUploadUrl(eq(StoragePort.IMPORTS_BUCKET), startsWith("uploads/writing_file/" + admin + "/")))
                .thenReturn("https://storage.test/upload?token=w");
        json(post("/v1/admin/uploads"),
                "{\"purpose\":\"writing_file\",\"filename\":\"../de thi.pdf\",\"contentType\":\"application/pdf\",\"bytes\":10}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bucket").value("imports"))
                .andExpect(jsonPath("$.publicUrl").doesNotExist())
                .andExpect(jsonPath("$.path").value(org.hamcrest.Matchers.endsWith("-de_thi.pdf")));
        json(post("/v1/admin/uploads"),
                "{\"purpose\":\"image\",\"filename\":\"a.exe\",\"contentType\":\"application/x-msdownload\",\"bytes\":10}")
                .andExpect(status().isUnprocessableEntity());
        json(post("/v1/admin/uploads"),
                "{\"purpose\":\"writing_file\",\"filename\":\"a.pdf\",\"contentType\":\"application/pdf\",\"bytes\":0}")
                .andExpect(status().isUnprocessableEntity());
    }

    String newPrompt(String text, int min, int max) {
        return "{\"text\":\"" + text + "\",\"rubricHint\":\"Nêu hai ý\",\"minWords\":" + min + ",\"maxWords\":" + max
                + ",\"topic\":\"" + topic + "\",\"cefrLevel\":\"B1\",\"taskType\":\"email\"}";
    }

    @Test
    void manualCreateEmbedsWarnsDuplicatesAndLogs() throws Exception {
        float[] same = new float[768];
        same[3] = 1f;
        UUID existing = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO question_bank (question_id, question_text, question_type, question_purpose, payload, topic,
                                           cefr_level, embedding_vector, embedding_model, created_by)
                VALUES (?, 'Email a friend', 'email', 'writing_prompt', '{}'::jsonb, ?, 'B1', ?::vector, 'm', ?)
                """, existing, topic, java.util.Arrays.toString(same).replace(" ", ""), admin);
        String body = json(post("/v1/admin/question-bank"), newPrompt("Write an email to a friend", 40, 120))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.item.skill").value("writing"))
                .andExpect(jsonPath("$.item.writing.status").value("active"))
                .andExpect(jsonPath("$.item.writing.hasEmbedding").value(true))
                .andExpect(jsonPath("$.item.writing.taskType").value("email"))
                .andExpect(jsonPath("$.item.writing.rubricHint").value("Nêu hai ý"))
                .andExpect(jsonPath("$.duplicates[?(@.itemId == '" + existing + "')]").exists())
                .andReturn().getResponse().getContentAsString();
        UUID id = UUID.fromString(body.replaceFirst("^.*?\"itemId\":\"([0-9a-f-]{36})\".*$", "$1"));
        assertThat(logs("question.create", id)).isEqualTo(1);
        call(get("/v1/admin/question-bank").param("topic", topic).param("q", "friend"))
                .andExpect(jsonPath("$.items[0].minWords").isNumber());

        // Luật kiểm chung với writing-import-cases.json
        json(post("/v1/admin/question-bank"), newPrompt(" ", 10, 400))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.details[0].code").value("TEXT_REQUIRED"))
                .andExpect(jsonPath("$.error.details[1].code").value("MIN_WORDS_TOO_LOW"))
                .andExpect(jsonPath("$.error.details[2].code").value("MAX_WORDS_TOO_HIGH"));
    }

    @Test
    void embeddingFailureReturns503AndSavesNothing() throws Exception {
        when(embedding.embed(anyString(), any())).thenThrow(new com.pela.shared.application.port.out.AiCallException(
                com.pela.shared.application.port.out.AiCallException.Kind.TIMEOUT, "slow", null));
        Integer before = jdbc.queryForObject("SELECT count(*) FROM question_bank WHERE topic = ?", Integer.class, topic);
        json(post("/v1/admin/question-bank"), newPrompt("Write about rain", 40, 120))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error.code").value("EMBEDDING_UNAVAILABLE"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM question_bank WHERE topic = ?", Integer.class, topic))
                .isEqualTo(before);
        // C5: đổi nội dung mà embed lỗi → 503, giữ nguyên đề cũ
        UUID p = prompt("Original");
        json(patch("/v1/admin/question-bank/" + p), "{\"text\":\"Changed\"}")
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error.code").value("EMBEDDING_UNAVAILABLE"));
        assertThat(jdbc.queryForObject("SELECT question_text FROM question_bank WHERE question_id = ?", String.class, p))
                .isEqualTo("Original");
    }

    /** Chờ tới khi có một phiên DB đang đợi khoá dòng (yêu cầu chạy song song đã tới bước khoá). */
    void awaitLockWaiter() throws InterruptedException {
        for (int i = 0; i < 200; i++) {
            // Trong một transaction, pg_stat_activity chỉ được chụp một lần nếu không xoá bản chụp
            jdbc.execute("SELECT pg_stat_clear_snapshot()");
            Integer waiting = jdbc.queryForObject("""
                    SELECT count(*) FROM pg_stat_activity
                    WHERE wait_event_type = 'Lock' AND query LIKE '%question_bank%FOR UPDATE%' AND pid <> pg_backend_pid()
                    """, Integer.class);
            if (waiting != null && waiting > 0) {
                return;
            }
            Thread.sleep(25);
        }
        throw new AssertionError("The concurrent edit never waited for the row lock");
    }

    /** Admin khác giữ dòng và chạy {@code otherAdmin}, commit khi {@code edit} đã đứng chờ khoá; trả kết quả của edit. */
    ResultActions editWhile(Runnable otherAdmin, java.util.concurrent.Callable<ResultActions> edit) throws Exception {
        try (var pool = java.util.concurrent.Executors.newSingleThreadExecutor()) {
            var pending = tx.execute(status -> {
                otherAdmin.run();
                var future = pool.submit(edit);
                try {
                    awaitLockWaiter();
                } catch (InterruptedException e) {
                    throw new IllegalStateException(e);
                }
                return future;
            });
            return pending.get(20, java.util.concurrent.TimeUnit.SECONDS);
        }
    }

    @Test
    void concurrentEditNeverLeavesTextWithTheEmbeddingOfAnotherText() throws Exception {
        UUID p = prompt("Original");
        UUID cached = cache(p);
        // Admin A đổi nội dung thành "From A"; Admin B gửi lại đúng nội dung cũ đang thấy trên màn hình
        editWhile(() -> jdbc.update("""
                UPDATE question_bank SET question_text = 'From A', embedding_model = 'model-of-A',
                       embedding_vector = array_fill(0.5::real, ARRAY[768])::vector WHERE question_id = ?
                """, p), () -> json(patch("/v1/admin/question-bank/" + p), "{\"text\":\"Original\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.writing.text").value("Original"));

        var row = jdbc.queryForMap("SELECT question_text, embedding_model, (embedding_vector::real[])[4] AS v "
                + "FROM question_bank WHERE question_id = ?", p);
        assertThat(row).containsEntry("question_text", "Original").containsEntry("v", 1f);
        assertThat(row.get("embedding_model")).isNotEqualTo("model-of-A");
        assertThat(cacheStatus(cached)).isEqualTo("expired");
        // Nhật ký ghi đúng bản bị thay thế
        assertThat(jdbc.queryForObject("SELECT detail #>> '{before,text}' FROM admin_action_log WHERE target_id = ?",
                String.class, p.toString())).isEqualTo("From A");
    }

    @Test
    void editIsRejectedWhenAnotherAdminRetiresThePromptFirst() throws Exception {
        UUID p = prompt("Original");
        editWhile(() -> jdbc.update("UPDATE question_bank SET status = 'retired', retired_at = now() WHERE question_id = ?",
                p), () -> json(patch("/v1/admin/question-bank/" + p), "{\"maxWords\":150}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("QUESTION_RETIRED"));
        assertThat(jdbc.queryForObject("SELECT payload ->> 'max_words' FROM question_bank WHERE question_id = ?",
                String.class, p)).isEqualTo("120");
        assertThat(logs("question.update", p)).isZero();
    }

    @Test
    void wordRangeIsRecheckedAgainstTheLockedPrompt() throws Exception {
        UUID p = prompt("Original");
        editWhile(() -> jdbc.update("""
                UPDATE question_bank SET payload = payload || '{"max_words":60}'::jsonb WHERE question_id = ?
                """, p), () -> json(patch("/v1/admin/question-bank/" + p), "{\"minWords\":100}"))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void importJobsAreFilteredSortedAndPaged() throws Exception {
        // Thời điểm riêng để các job này luôn đứng đầu, không phụ thuộc job của test khác
        UUID[] jobs = {UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID()};
        String[] kinds = {"listening_csv", "writing_file", "writing_file"};
        String[] states = {"queued", "failed", "preview_ready"};
        for (int i = 0; i < 3; i++) {
            jdbc.update("""
                    INSERT INTO import_job (job_id, kind, files, total_bytes, status, preview, created_by, created_at)
                    VALUES (?, ?, '[{"path":"x","bytes":10,"filename":"tep.txt"}]'::jsonb, 10, ?, ?::jsonb, ?,
                            now() + make_interval(years => 1, secs => ?))
                    """, jobs[i], kinds[i], states[i], i == 2 ? "{\"items\":[{},{}]}" : null, admin, i);
        }
        try {
            call(get("/v1/admin/imports").param("kind", "writing_file").param("limit", "1")).andExpect(status().isOk())
                    .andExpect(jsonPath("$.items.length()").value(1))
                    .andExpect(jsonPath("$.items[0].jobId").value(jobs[2].toString()))
                    .andExpect(jsonPath("$.items[0].fileName").value("tep.txt"))
                    .andExpect(jsonPath("$.items[0].itemCount").value(2))
                    .andExpect(jsonPath("$.page").value(1));
            call(get("/v1/admin/imports").param("kind", "writing_file").param("limit", "1").param("page", "2"))
                    .andExpect(jsonPath("$.items[0].jobId").value(jobs[1].toString()))
                    .andExpect(jsonPath("$.items[0].itemCount").value(0));
            call(get("/v1/admin/imports").param("status", "queued,failed").param("limit", "2"))
                    .andExpect(jsonPath("$.items[0].jobId").value(jobs[1].toString()))
                    .andExpect(jsonPath("$.items[1].jobId").value(jobs[0].toString()));
            call(get("/v1/admin/imports").param("sort", "createdAt:asc").param("limit", "1"))
                    .andExpect(jsonPath("$.items[0].jobId").value(org.hamcrest.Matchers.not(jobs[2].toString())));
        } finally {
            jdbc.update("DELETE FROM import_job WHERE job_id = ANY (?)", (Object) jobs);
        }
        for (String[] bad : new String[][] {{"kind", "listening_audio"}, {"status", "done"}, {"sort", "error:asc"},
                {"limit", "0"}}) {
            call(get("/v1/admin/imports").param(bad[0], bad[1])).andExpect(status().isUnprocessableEntity());
        }
    }

    @Test
    void listeningOptionsComeFromSettings() throws Exception {
        prompt("Describe your street");
        call(get("/v1/admin/listening/options")).andExpect(status().isOk())
                .andExpect(jsonPath("$.voices.length()").value(30))
                .andExpect(jsonPath("$.voices[?(@ == 'Kore')]").exists())
                .andExpect(jsonPath("$.topics[?(@ == '" + topic + "')]").exists())
                .andExpect(jsonPath("$.limits.maxSpeakers").value(2))
                .andExpect(jsonPath("$.limits.maxTranscriptChars").value(3000))
                .andExpect(jsonPath("$.limits.maxCsvBytes").value(2 * 1024 * 1024))
                .andExpect(jsonPath("$.limits.maxFileBytes").value(5 * 1024 * 1024));
    }
}
