package com.pela.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.pela.admin.application.port.in.ProcessImportJobUseCase;
import com.pela.shared.application.port.out.StoragePort;
import com.pela.support.PostgresIntegrationTest;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Lô G4: UC-18, BR-34, BR-35. Storage được mock. */
@AutoConfigureMockMvc
class RoadmapAdminIT extends PostgresIntegrationTest {

    static final ObjectMapper JSON = new ObjectMapper();

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    ProcessImportJobUseCase processor;

    @MockitoBean
    StoragePort storage;

    final Map<String, byte[]> files = new HashMap<>();
    UUID admin;
    UUID learner;
    String topic;
    String level;

    @BeforeEach
    void setUp() {
        admin = user("admin", "A1");
        // Mỗi test một trình độ ít dùng để không đụng order/tên Topic của test khác
        level = "C2";
        learner = user("learner", level);
        topic = "Topic " + UUID.randomUUID().toString().substring(0, 8);
        doAnswer(inv -> {
            files.put(inv.getArgument(1), inv.getArgument(2));
            return null;
        }).when(storage).upload(eq(StoragePort.IMPORTS_BUCKET), anyString(), any(), anyString());
        when(storage.download(eq(StoragePort.IMPORTS_BUCKET), anyString()))
                .thenAnswer(inv -> files.get((String) inv.getArgument(1)));
    }

    /** Topic của test nằm chung DB với các IT khác (lộ trình C2): xoá sau mỗi test. */
    @AfterEach
    void cleanUp() {
        jdbc.update("DELETE FROM topic WHERE name = ?", topic);
        jdbc.update("DELETE FROM vocabulary WHERE topic = ? AND source = 'curated'", topic);
    }

    UUID user(String role, String cefr) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", id, "rm-" + id + "@example.test");
        jdbc.update("UPDATE users SET role = ?, status = 'active', cefr_level = ? WHERE user_id = ?", role, cefr, id);
        return id;
    }

    ResultActions call(MockHttpServletRequestBuilder r) throws Exception {
        return mvc.perform(r.with(jwt().jwt(j -> j.subject(admin.toString()))));
    }

    String csv(int words) {
        StringBuilder sb = new StringBuilder(
                "cefr_level,topic,topic_order,lesson_order,word,part_of_speech,ipa,meaning,example_sentence,"
                        + "example_meaning,image_url,audio_url\n");
        for (int i = 0; i < words; i++) {
            sb.append(level).append(',').append(topic).append(",,").append(i < 10 ? 1 : 2).append(",w").append(i)
                    .append(",noun,,nghĩa ").append(i).append(",,,,\n");
        }
        return sb.toString();
    }

    JsonNode upload(String content) throws Exception {
        String body = call(multipart("/v1/admin/imports").file(new MockMultipartFile("file", "roadmap.csv", "text/csv",
                content.getBytes(StandardCharsets.UTF_8))).param("kind", "roadmap_csv"))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.status").value("queued"))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        UUID jobId = UUID.fromString(JSON.readTree(body).get("jobId").asText());
        processor.process(jobId);
        return JSON.readTree(call(get("/v1/admin/imports/" + jobId + "/roadmap")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    int logs(String action, String target) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM admin_action_log WHERE action_type = ? AND target_id = ?",
                Integer.class, action, target);
        return n == null ? 0 : n;
    }

    @Test
    void importEditSavePublishAndRestrictPublishedEdits() throws Exception {
        JsonNode job = upload(csv(19));
        String jobId = job.get("jobId").asText();
        assertThat(job.get("status").asText()).isEqualTo("preview_ready");
        assertThat(job.get("canSave").asBoolean()).isFalse();
        assertThat(job.get("issues").get(0).get("code").asText()).isEqualTo("TOPIC_WORD_COUNT");
        call(post("/v1/admin/imports/" + jobId + "/roadmap/save")).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("PREVIEW_HAS_ERRORS"));

        // Admin thêm một từ trong preview
        ObjectNode topicNode = (ObjectNode) job.get("topics").get(0);
        ObjectNode extra = JSON.createObjectNode().put("word", "w19").put("partOfSpeech", "noun").put("meaning", "nghĩa 19");
        ((com.fasterxml.jackson.databind.node.ArrayNode) topicNode.get("lessons").get(1).get("words")).add(extra);
        call(put("/v1/admin/imports/" + jobId + "/roadmap").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(Map.of("topics", job.get("topics")))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.canSave").value(true));
        String saved = call(post("/v1/admin/imports/" + jobId + "/roadmap/save")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("saved"))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        String topicId = JSON.readTree(saved).get("savedTopicIds").get(0).asText();
        assertThat(logs("roadmap.import_save", jobId)).isEqualTo(1);

        JsonNode detail = JSON.readTree(call(get("/v1/admin/topics/" + topicId))
                .andExpect(jsonPath("$.topic.status").value("draft"))
                .andExpect(jsonPath("$.topic.wordCount").value(20))
                .andExpect(jsonPath("$.lessons.length()").value(2))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
        String vocabId = detail.get("lessons").get(0).get("words").get(0).get("vocabId").asText();
        call(get("/v1/admin/topics").param("cefrLevel", level).param("q", topic))
                .andExpect(jsonPath("$.total").value(1));

        // Learner chưa thấy Topic nháp; thấy sau khi phát hành và có thông báo
        assertThat(jdbc.queryForObject("SELECT count(*) FROM lesson WHERE topic_id = ?::uuid AND status = 'draft'",
                Integer.class, topicId)).isEqualTo(2);
        call(post("/v1/admin/topics/" + topicId + "/publish")).andExpect(status().isOk())
                .andExpect(jsonPath("$.topic.topic.status").value("published"))
                .andExpect(jsonPath("$.notifiedLearners").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM notification WHERE user_id = ? AND type = 'new_content'
                """, Integer.class, learner)).isEqualTo(1);
        call(post("/v1/admin/topics/" + topicId + "/publish")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("TOPIC_ALREADY_PUBLISHED"));
        assertThat(logs("topic.publish", topicId)).isEqualTo(1);

        // A1: đã phát hành chỉ sửa nội dung từ
        call(patch("/v1/admin/topics/" + topicId).contentType(MediaType.APPLICATION_JSON)
                .content("{\"words\":[{\"vocabId\":\"" + vocabId + "\",\"meaning\":\"nghĩa mới\",\"ipa\":\"/x/\"}]}"))
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT meaning FROM vocabulary WHERE vocab_id = ?::uuid", String.class,
                vocabId)).isEqualTo("nghĩa mới");
        call(patch("/v1/admin/topics/" + topicId).contentType(MediaType.APPLICATION_JSON)
                .content("{\"words\":[{\"vocabId\":\"" + vocabId + "\",\"word\":\"changed\"}]}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("PUBLISHED_TOPIC_RESTRICTED"));
        call(patch("/v1/admin/topics/" + topicId).contentType(MediaType.APPLICATION_JSON)
                .content("{\"words\":[{\"vocabId\":\"" + UUID.randomUUID() + "\",\"meaning\":\"x\"}]}"))
                .andExpect(status().isUnprocessableEntity());
        assertThat(logs("topic.update", topicId)).isEqualTo(1);

        // Nhập lại cùng Topic thì báo trùng
        JsonNode again = upload(csv(20));
        assertThat(again.get("issues").toString()).contains("TOPIC_EXISTS");
    }

    @Test
    void wrongHeaderFailsJobAndTemplateDownloads() throws Exception {
        JsonNode job = upload("word,meaning\nmother,mẹ\n");
        assertThat(job.get("status").asText()).isEqualTo("failed");
        assertThat(job.get("issues").get(0).get("code").asText()).isEqualTo("MISSING_COLUMN");
        call(get("/v1/admin/imports/templates/roadmap")).andExpect(status().isOk());
        call(post("/v1/admin/imports/" + job.get("jobId").asText() + "/reprocess")).andExpect(status().isOk());
    }

    String saveDraft() throws Exception {
        JsonNode job = upload(csv(20));
        String saved = call(post("/v1/admin/imports/" + job.get("jobId").asText() + "/roadmap/save"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        return JSON.readTree(saved).get("savedTopicIds").get(0).asText();
    }

    @Test
    void draftTopicCanBeDeletedButSharedWordsAndPublishedTopicsAreProtected() throws Exception {
        String topicId = saveDraft();
        UUID w0 = jdbc.queryForObject("""
                SELECT lv.vocab_id FROM lesson_vocab lv JOIN lesson l ON l.lesson_id = lv.lesson_id
                JOIN vocabulary v ON v.vocab_id = lv.vocab_id WHERE l.topic_id = ?::uuid AND v.word = 'w0'
                """, UUID.class, topicId);
        // Topic khác dùng chung từ w0 (K23)
        UUID other = UUID.randomUUID();
        UUID otherLesson = UUID.randomUUID();
        jdbc.update("INSERT INTO topic (topic_id, cefr_level, name, order_index, status) VALUES (?, 'C2', ?, "
                + "(SELECT COALESCE(max(order_index), 0) + 1 FROM topic WHERE cefr_level = 'C2'), 'draft')",
                other, topic + " other");
        jdbc.update("INSERT INTO lesson (lesson_id, topic_id, order_index, new_word_count, status) "
                + "VALUES (?, ?, 1, 1, 'draft')", otherLesson, other);
        jdbc.update("INSERT INTO lesson_vocab (lesson_id, vocab_id, is_new_word) VALUES (?, ?, true)", otherLesson, w0);
        try {
            call(patch("/v1/admin/topics/" + topicId).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"words\":[{\"vocabId\":\"" + w0 + "\",\"word\":\"changed\"}]}"))
                    .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("WORD_SHARED"));
            call(patch("/v1/admin/topics/" + topicId).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"words\":[{\"vocabId\":\"" + w0 + "\",\"imageUrl\":\"http://x.test/a.png\"}]}"))
                    .andExpect(status().isUnprocessableEntity());

            // K24: xoá hẳn Topic nháp; từ dùng chung được giữ, từ riêng của Topic bị xoá
            call(delete("/v1/admin/topics/" + topicId)).andExpect(status().isNoContent());
            assertThat(jdbc.queryForObject("SELECT count(*) FROM topic WHERE topic_id = ?::uuid", Integer.class,
                    topicId)).isZero();
            assertThat(jdbc.queryForObject("SELECT count(*) FROM vocabulary WHERE vocab_id = ?", Integer.class, w0))
                    .isEqualTo(1);
            assertThat(jdbc.queryForObject("SELECT count(*) FROM vocabulary WHERE word = 'w1' AND topic = ?",
                    Integer.class, topic)).isZero();
            assertThat(logs("topic.delete", topicId)).isEqualTo(1);
            call(delete("/v1/admin/topics/" + topicId)).andExpect(status().isNotFound());
        } finally {
            jdbc.update("DELETE FROM topic WHERE topic_id = ?", other);
        }

        // Đã phát hành: không xoá, không sửa từ loại
        String published = saveDraft();
        call(post("/v1/admin/topics/" + published + "/publish")).andExpect(status().isOk());
        String vocabId = jdbc.queryForObject("""
                SELECT lv.vocab_id::text FROM lesson_vocab lv JOIN lesson l ON l.lesson_id = lv.lesson_id
                WHERE l.topic_id = ?::uuid LIMIT 1
                """, String.class, published);
        call(patch("/v1/admin/topics/" + published).contentType(MediaType.APPLICATION_JSON)
                .content("{\"words\":[{\"vocabId\":\"" + vocabId + "\",\"partOfSpeech\":\"verb\"}]}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("PUBLISHED_TOPIC_RESTRICTED"));
        call(delete("/v1/admin/topics/" + published)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("TOPIC_PUBLISHED"));
    }
}
