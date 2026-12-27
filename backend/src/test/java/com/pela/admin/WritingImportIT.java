package com.pela.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.pela.admin.application.port.in.WritingImportJobUseCase;
import com.pela.shared.application.port.out.AiCallException;
import com.pela.shared.application.port.out.AiCallException.Kind;
import com.pela.shared.application.port.out.EmbeddingPort;
import com.pela.shared.application.port.out.LlmPort;
import com.pela.shared.application.port.out.LlmPort.Attachment;
import com.pela.shared.application.port.out.LlmPort.LlmResult;
import com.pela.shared.application.port.out.StoragePort;
import com.pela.support.PostgresIntegrationTest;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * UC-19 nhập tệp đề Writing (API-34, API-35, BR-14, Admin.QuestionBank.Duplicates) trên DB thật:
 * <ul>
 * <li>tạo job từ tệp đã tải lên và trích đề;</li>
 * <li>cảnh báo đề trùng, sửa, kiểm lại, lưu kèm embedding;</li>
 * <li>lỗi AI → failed / chờ hạn mức;</li>
 * <li>từ chối .doc.</li>
 * </ul>
 * LlmPort, EmbeddingPort, StoragePort được mock; không gọi Gemini / Supabase.
 */
@AutoConfigureMockMvc
class WritingImportIT extends PostgresIntegrationTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final int DIMS = 768;
    private static final Random NOISE = new Random(15);

    @Autowired
    MockMvc mvc;
    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    WritingImportJobUseCase imports;
    @Autowired
    com.pela.admin.application.port.in.PurgeImportSourcesUseCase purge;
    @MockitoBean
    LlmPort llm;
    @MockitoBean
    EmbeddingPort embedding;
    @MockitoBean
    StoragePort storage;

    private final Map<String, byte[]> objects = new ConcurrentHashMap<>();
    private final Map<String, float[]> vectors = new ConcurrentHashMap<>();
    private final AtomicInteger embedCalls = new AtomicInteger();
    private final AtomicReference<Object> extraction = new AtomicReference<>();
    private final AtomicReference<Map<String, String>> lastVars = new AtomicReference<>();
    private final AtomicReference<List<Attachment>> lastAttachments = new AtomicReference<>();
    private UUID admin;
    private String topic;
    private UUID bankPrompt;

    @BeforeEach
    void setUp() {
        admin = createAdmin();
        topic = "WritingImportIT-" + UUID.randomUUID().toString().substring(0, 8);
        objects.clear();
        vectors.clear();
        doAnswer(inv -> {
            objects.put(inv.getArgument(0) + "/" + inv.getArgument(1), inv.getArgument(2));
            return null;
        }).when(storage).upload(anyString(), anyString(), any(), anyString());
        when(storage.download(anyString(), anyString())).thenAnswer(inv -> {
            byte[] content = objects.get(inv.getArgument(0) + "/" + inv.getArgument(1));
            if (content == null) {
                throw new StoragePort.StorageException("not found", null);
            }
            return content;
        });
        when(storage.signedUploadUrl(anyString(), anyString())).thenReturn("https://storage.test/upload?token=t");
        when(embedding.embed(anyString(), any())).thenAnswer(inv -> {
            embedCalls.incrementAndGet();
            return vectors.computeIfAbsent(inv.getArgument(0), t -> vec(1000 + vectors.size()));
        });
        when(embedding.embed(anyString(), any(), any(Duration.class))).thenAnswer(inv ->
                embedding.embed(inv.getArgument(0), inv.getArgument(1)));
        when(llm.generateJson(eq("writing_extraction"), anyMap(), anyList(), any(), any(Duration.class)))
                .thenAnswer(inv -> {
                    lastVars.set(inv.getArgument(1));
                    lastAttachments.set(inv.getArgument(2));
                    Object value = extraction.get();
                    if (value instanceof AiCallException e) {
                        throw e;
                    }
                    return new LlmResult<>(JSON.convertValue(value, (Class<?>) inv.getArgument(3)), 1, "gemini-test");
                });
        // Đề đang dùng trong kho; đề nhập "giống hệt" sẽ được gán đúng vector này
        float[] bankVector = vec(600);
        bankPrompt = insertBankPrompt("Write an email to a friend about your weekend.", bankVector);
        vectors.put("Write an email to your friend about what you did last weekend.", bankVector);
    }

    @Test
    void extractsFlagsDuplicatesEditsAndSavesWithEmbeddings() throws Exception {
        extraction.set(Map.of("prompts", List.of(
                prompt(2, "Write an email to your friend about what you did last weekend.", topic, "A2", 40, 80,
                        "Mentions two activities.", "file"),
                prompt(1, "Describe your favourite food and explain why you like it.", topic, "A1", 20, 40,
                        "Names the food and gives one reason.", "ai_suggested"),
                prompt(3, "  ", topic, "B1", 60, 100, "x", "file"),
                prompt(4, "Write an essay about city life.", "Unknown topic", "B2", 150, 200, "Gives both sides.",
                        "ai_suggested"))));

        UUID jobId = createJob("tasks.txt", "\uFEFF1. Describe your favourite food...\n2. Write an email...");
        imports.process(jobId);

        JsonNode job = getJob(jobId);
        assertThat(job.path("status").asText()).isEqualTo("preview_ready");
        assertThat(job.path("kind").asText()).isEqualTo("writing_file");
        assertThat(job.path("fileName").asText()).isEqualTo("tasks.txt");
        // Xếp theo order, bỏ đề rỗng
        assertThat(job.path("items")).hasSize(3);
        assertThat(job.at("/items/0/noteSource").asText()).isEqualTo("ai");
        assertThat(job.at("/items/1/noteSource").asText()).isEqualTo("file");
        assertThat(job.at("/items/1/duplicates/0/itemId").asText()).isEqualTo(bankPrompt.toString());
        assertThat(job.at("/items/1/duplicates/0/similarity").asDouble()).isGreaterThan(0.95);
        assertThat(job.at("/items/0/duplicates")).isEmpty();
        assertThat(job.at("/items/0/edited").asBoolean()).isFalse();
        assertThat(codes(job)).contains("PROMPT_TEXT_EMPTY", "TOPIC_UNKNOWN");
        // TXT: chuỗi UTF-8 đã bỏ BOM, gửi dạng văn bản; danh sách topic nằm trong prompt
        assertThat(lastVars.get().get("document_text")).startsWith("1. Describe");
        assertThat(lastVars.get().get("topics")).contains(topic);
        assertThat(lastAttachments.get()).isEmpty();

        // Topic lạ → không lưu được
        mvc.perform(admin(post("/v1/admin/imports/{id}/save", jobId)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.details[0].itemIndex").value(2))
                .andExpect(jsonPath("$.error.details[0].code").value("TOPIC_UNKNOWN"));

        // Admin sửa topic của thẻ 3 → edited; thẻ không đổi chữ giữ cảnh báo trùng
        ArrayNode items = (ArrayNode) job.path("items").deepCopy();
        ((ObjectNode) items.get(2)).put("topic", topic);
        JsonNode edited = json(mvc.perform(admin(patch("/v1/admin/imports/{id}/preview", jobId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(JSON.createObjectNode().set("items", items).toString()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertThat(edited.at("/items/2/edited").asBoolean()).isTrue();
        assertThat(edited.at("/items/1/duplicates/0/itemId").asText()).isEqualTo(bankPrompt.toString());
        assertThat(codes(edited)).doesNotContain("TOPIC_UNKNOWN");

        int callsBeforeSave = embedCalls.get();
        JsonNode saved = json(mvc.perform(admin(post("/v1/admin/imports/{id}/save", jobId)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        // BR-14: lưu kèm embedding; chữ không đổi nên dùng lại vector lúc kiểm trùng, không gọi AI thêm
        assertThat(embedCalls.get()).isEqualTo(callsBeforeSave);
        assertThat(saved.path("itemIds")).hasSize(3);
        UUID first = UUID.fromString(saved.at("/itemIds/0").asText());
        Map<String, Object> row = jdbc.queryForMap("""
                SELECT status, question_type, topic, cefr_level, embedding_vector IS NOT NULL AS has_vector, embedding_model
                FROM question_bank WHERE question_id = ?""", first);
        assertThat(row).containsEntry("status", "active").containsEntry("question_type", "paragraph")
                .containsEntry("cefr_level", "A1").containsEntry("has_vector", true)
                .containsEntry("embedding_model", "gemini-embedding-001");
        assertThat(getJob(jobId).path("status").asText()).isEqualTo("saved");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM admin_action_log WHERE admin_id = ? AND action_type = 'import_job.save'",
                Integer.class, admin)).isEqualTo(1);
    }

    @Test
    void docxTextAndPdfAttachmentReachTheModel() throws Exception {
        extraction.set(Map.of("prompts", List.of(prompt(1, "Describe your home.", topic, "A1", 20, 40, "Note", "file"))));

        UUID docxJob = createJob("tasks.docx", docx("Task 1", "Describe your home."));
        imports.process(docxJob);
        assertThat(lastVars.get().get("document_text")).isEqualTo("Task 1\nDescribe your home.");
        assertThat(lastAttachments.get()).isEmpty();

        byte[] pdf = "%PDF-1.7\n%test".getBytes(StandardCharsets.US_ASCII);
        UUID pdfJob = createJob("tasks.pdf", pdf);
        imports.process(pdfJob);
        assertThat(lastAttachments.get()).hasSize(1);
        assertThat(lastAttachments.get().getFirst().mimeType()).isEqualTo("application/pdf");
        assertThat(getJob(pdfJob).path("status").asText()).isEqualTo("preview_ready");
    }

    @Test
    void legacyDocAndForeignPathsAreRejected() throws Exception {
        byte[] doc = {(byte) 0xD0, (byte) 0xCF, 0x11, (byte) 0xE0, (byte) 0xA1, (byte) 0xB1, 0x1A, (byte) 0xE1, 1, 2};
        String path = upload("old.doc", doc);
        mvc.perform(admin(post("/v1/admin/imports")).contentType(MediaType.APPLICATION_JSON)
                        .content(request(path, "old.doc")))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("UNSUPPORTED_FILE_TYPE"))
                .andExpect(jsonPath("$.error.message").value(org.hamcrest.Matchers.containsString(".docx or .pdf")));
        // Kiểm theo nội dung, không theo tên: PDF đặt tên .txt vẫn là PDF; ảnh đặt tên .docx bị từ chối
        String png = upload("fake.docx", new byte[] {(byte) 0x89, 'P', 'N', 'G', 0, 0});
        mvc.perform(admin(post("/v1/admin/imports")).contentType(MediaType.APPLICATION_JSON)
                        .content(request(png, "fake.docx")))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("UNSUPPORTED_FILE_TYPE"));
        // .doc bị chặn ngay khi xin URL tải lên
        mvc.perform(admin(post("/v1/admin/uploads")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"writing_file\",\"filename\":\"old.doc\",\"contentType\":\"application/msword\",\"bytes\":10}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("UNSUPPORTED_FILE_TYPE"));
        // Tệp của Admin khác / ngoài thư mục tải lên
        objects.put("imports/uploads/writing_file/" + UUID.randomUUID() + "/x.txt", "hi".getBytes(StandardCharsets.UTF_8));
        mvc.perform(admin(post("/v1/admin/imports")).contentType(MediaType.APPLICATION_JSON)
                        .content(request("jobs/other/source.csv", "x.txt")))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.details[0].code").value("OBJECT_PATH_INVALID"));
    }

    @Test
    void aiErrorFailsTheJobAndReprocessRunsItAgain() throws Exception {
        extraction.set(new AiCallException(Kind.INVALID_JSON, "bad"));
        UUID jobId = createJob("tasks.txt", "1. Describe your home.");
        imports.process(jobId);
        JsonNode failed = getJob(jobId);
        assertThat(failed.path("status").asText()).isEqualTo("failed");
        assertThat(failed.path("error").asText()).isEqualTo("EXTRACTION_FAILED");

        extraction.set(new AiCallException(Kind.SAFETY_BLOCKED, "blocked"));
        mvc.perform(admin(post("/v1/admin/imports/{id}/reprocess", jobId))).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("queued"));
        imports.process(jobId);
        assertThat(getJob(jobId).path("error").asText()).isEqualTo("EXTRACTION_BLOCKED");

        extraction.set(Map.of("prompts", List.of(prompt(1, "Describe your home.", topic, "A1", 20, 40, "Note", "file"))));
        mvc.perform(admin(post("/v1/admin/imports/{id}/reprocess", jobId))).andExpect(status().isOk());
        imports.process(jobId);
        JsonNode ok = getJob(jobId);
        assertThat(ok.path("status").asText()).isEqualTo("preview_ready");
        assertThat(ok.path("attempts").asInt()).isEqualTo(2);
    }

    @Test
    void dailyQuotaParksTheJobUntilTheNextProviderDay() throws Exception {
        extraction.set(new AiCallException(Kind.RATE_LIMITED, "429", null, null, true));
        UUID jobId = createJob("tasks.txt", "1. Describe your home.");
        imports.process(jobId);

        JsonNode job = getJob(jobId);
        assertThat(job.path("status").asText()).isEqualTo("queued");
        assertThat(job.path("error").asText()).isEqualTo("AI_QUOTA_EXHAUSTED");
        Instant retryAt = jdbc.queryForObject("SELECT retry_at FROM import_job WHERE job_id = ?", java.sql.Timestamp.class,
                jobId).toInstant();
        assertThat(retryAt).isAfter(Instant.now().plus(Duration.ofMinutes(5)));
        // Không bị job hàng đợi nhận lại trước giờ hẹn (không đốt lượt vô ích)
        imports.processQueued(100);
        assertThat(getJob(jobId).path("status").asText()).isEqualTo("queued");
    }

    @Test
    void recheckRecomputesDuplicatesAndSaveFailsCleanlyWhenEmbeddingIsDown() throws Exception {
        extraction.set(Map.of("prompts", List.of(prompt(1, "Describe your home.", topic, "A1", 20, 40, "Note", "file"))));
        UUID jobId = createJob("tasks.txt", "1. Describe your home.");
        imports.process(jobId);
        JsonNode job = getJob(jobId);

        // Admin đổi chữ thành đề giống đề trong kho → cảnh báo cũ bị bỏ, "Xử lý lại" thẻ thì có cảnh báo mới
        ArrayNode items = (ArrayNode) job.path("items").deepCopy();
        ((ObjectNode) items.get(0)).put("text", "Write an email to your friend about what you did last weekend.");
        mvc.perform(admin(patch("/v1/admin/imports/{id}/preview", jobId)).contentType(MediaType.APPLICATION_JSON)
                        .content(JSON.createObjectNode().set("items", items).toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].duplicates").isEmpty());
        mvc.perform(admin(post("/v1/admin/imports/{id}/reprocess", jobId)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"itemIndex\":0}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].duplicates[0].itemId").value(bankPrompt.toString()));

        // Đổi chữ lần nữa (vector cũ không còn dùng được), embedding hỏng → 503, job vẫn preview_ready
        ((ObjectNode) items.get(0)).put("text", "Describe your bedroom.");
        mvc.perform(admin(patch("/v1/admin/imports/{id}/preview", jobId)).contentType(MediaType.APPLICATION_JSON)
                .content(JSON.createObjectNode().set("items", items).toString())).andExpect(status().isOk());
        when(embedding.embed(anyString(), any())).thenThrow(new AiCallException(Kind.UPSTREAM_ERROR, "down"));
        mvc.perform(admin(post("/v1/admin/imports/{id}/save", jobId)))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error.code").value("EMBEDDING_UNAVAILABLE"));
        assertThat(getJob(jobId).path("status").asText()).isEqualTo("preview_ready");
    }

    /** Ba đề: thẻ 0 riêng; thẻ 1 và 2 gần giống nhau. */
    private UUID jobWithInFileDuplicates() throws Exception {
        vectors.put("Describe your school.", vec(700));
        vectors.put("Describe the school you go to.", vectors.get("Describe your school."));
        extraction.set(Map.of("prompts", List.of(
                prompt(1, "Describe your best friend.", topic, "A1", 20, 40, "Note", "file"),
                prompt(2, "Describe your school.", topic, "A1", 20, 40, "Note", "file"),
                prompt(3, "Describe the school you go to.", topic, "A1", 20, 40, "Note", "file"),
                prompt(4, " ", topic, "A1", 20, 40, "Note", "file"))));
        UUID jobId = createJob("tasks.txt", "tasks");
        imports.process(jobId);
        return jobId;
    }

    /** "vị trí:mã:số thẻ bị trùng" của các cảnh báo trùng trong tệp. */
    private static List<String> inFile(JsonNode job) {
        List<String> out = new ArrayList<>();
        job.path("warnings").forEach(w -> {
            if (w.path("code").asText().equals("DUPLICATE_IN_FILE")) {
                out.add(w.path("itemIndex").asInt() + "->" + w.path("message").asText().replaceAll(".*#(\\d+).*", "$1"));
            }
        });
        return out;
    }

    private JsonNode patchItems(UUID jobId, ArrayNode items) throws Exception {
        return json(mvc.perform(admin(patch("/v1/admin/imports/{id}/preview", jobId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(JSON.createObjectNode().set("items", items).toString()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    private org.springframework.test.web.servlet.ResultActions recheck(UUID jobId, int index) throws Exception {
        return mvc.perform(admin(post("/v1/admin/imports/{id}/reprocess", jobId))
                .contentType(MediaType.APPLICATION_JSON).content("{\"itemIndex\":" + index + "}"));
    }

    @Test
    void editingOneCardKeepsInFileAndWholeFileWarnings() throws Exception {
        UUID jobId = jobWithInFileDuplicates();
        JsonNode job = getJob(jobId);
        assertThat(inFile(job)).containsExactly("1->3", "2->2");

        // Sửa ghi chú chấm của thẻ 0: không cảnh báo nào mất
        ArrayNode items = (ArrayNode) job.path("items").deepCopy();
        ((ObjectNode) items.get(0)).put("scoringNote", "Fixed note");
        JsonNode edited = patchItems(jobId, items);
        assertThat(inFile(edited)).containsExactly("1->3", "2->2");
        assertThat(codes(edited)).contains("PROMPT_TEXT_EMPTY");

        // Xoá thẻ 0: cảnh báo theo vị trí mới
        items.remove(0);
        assertThat(inFile(patchItems(jobId, items))).containsExactly("0->2", "1->1");

        // Đổi chữ một thẻ của cặp: cả hai cảnh báo hết, cảnh báo của cả tệp vẫn còn
        ((ObjectNode) items.get(1)).put("text", "Describe your teacher.");
        JsonNode changed = patchItems(jobId, items);
        assertThat(inFile(changed)).isEmpty();
        assertThat(codes(changed)).contains("PROMPT_TEXT_EMPTY");
    }

    @Test
    void recheckRecomputesInFileDuplicatesForEveryCard() throws Exception {
        UUID jobId = jobWithInFileDuplicates();
        recheck(jobId, 2).andExpect(status().isOk());
        assertThat(inFile(getJob(jobId))).containsExactly("1->3", "2->2");

        // Thẻ 0 đổi thành giống hai thẻ kia: kiểm lại thẻ 0 thì hai thẻ kia cũng có cảnh báo trỏ tới nó
        ArrayNode items = (ArrayNode) getJob(jobId).path("items").deepCopy();
        ((ObjectNode) items.get(0)).put("text", "Write about your school.");
        vectors.put("Write about your school.", vectors.get("Describe your school."));
        patchItems(jobId, items);
        recheck(jobId, 0).andExpect(status().isOk());
        assertThat(inFile(getJob(jobId))).containsExactly("0->2", "0->3", "1->1", "1->3", "2->1", "2->2");
    }

    @Test
    void duplicateCheckWarningStaysUntilEveryCardIsRechecked() throws Exception {
        AtomicReference<Boolean> down = new AtomicReference<>(true);
        when(embedding.embed(anyString(), any())).thenAnswer(inv -> {
            if (down.get()) {
                throw new AiCallException(Kind.UPSTREAM_ERROR, "down");
            }
            return vectors.computeIfAbsent(inv.getArgument(0), t -> vec(1000 + vectors.size()));
        });
        UUID jobId = jobWithInFileDuplicates();
        assertThat(codes(getJob(jobId))).contains("DUPLICATE_CHECK_UNAVAILABLE");
        assertThat(codes(patchItems(jobId, (ArrayNode) getJob(jobId).path("items").deepCopy())))
                .contains("DUPLICATE_CHECK_UNAVAILABLE");
        down.set(false);
        recheck(jobId, 0).andExpect(status().isOk());
        recheck(jobId, 1).andExpect(status().isOk());
        assertThat(codes(getJob(jobId))).contains("DUPLICATE_CHECK_UNAVAILABLE").doesNotContain("DUPLICATE_IN_FILE");
        recheck(jobId, 2).andExpect(status().isOk());
        assertThat(codes(getJob(jobId))).doesNotContain("DUPLICATE_CHECK_UNAVAILABLE").contains("DUPLICATE_IN_FILE");
    }

    /** Admin khác sửa bản xem trước trong lúc Lưu / Xử lý lại đang chờ embedding → 409, bản sửa còn nguyên. */
    @Test
    void saveAndRecheckRefuseToOverwriteAConcurrentEdit() throws Exception {
        extraction.set(Map.of("prompts", List.of(prompt(1, "Describe your home.", topic, "A1", 20, 40, "Note", "file"))));
        UUID jobId = createJob("tasks.txt", "1. Describe your home.");
        imports.process(jobId);
        ArrayNode items = (ArrayNode) getJob(jobId).path("items").deepCopy();
        ((ObjectNode) items.get(0)).put("text", "Describe your garden.");
        patchItems(jobId, items);

        AtomicReference<String> concurrentText = new AtomicReference<>("Edited while saving.");
        when(embedding.embed(anyString(), any())).thenAnswer(inv -> {
            String text = concurrentText.getAndSet(null);
            if (text != null) {
                ArrayNode other = items.deepCopy();
                ((ObjectNode) other.get(0)).put("text", text);
                patchItems(jobId, other);
            }
            return vectors.computeIfAbsent(inv.getArgument(0), t -> vec(1000 + vectors.size()));
        });
        mvc.perform(admin(post("/v1/admin/imports/{id}/save", jobId))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("IMPORT_PREVIEW_CHANGED"));
        assertThat(getJob(jobId).path("status").asText()).isEqualTo("preview_ready");
        assertThat(getJob(jobId).at("/items/0/text").asText()).isEqualTo("Edited while saving.");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM question_bank WHERE topic = ?", Integer.class, topic))
                .isEqualTo(1); // chỉ có đề mẫu của setUp

        concurrentText.set("Edited while rechecking.");
        recheck(jobId, 0).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("IMPORT_PREVIEW_CHANGED"));
        assertThat(getJob(jobId).at("/items/0/text").asText()).isEqualTo("Edited while rechecking.");

        mvc.perform(admin(post("/v1/admin/imports/{id}/save", jobId))).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM question_bank WHERE topic = ? AND question_text = ?",
                Integer.class, topic, "Edited while rechecking.")).isEqualTo(1);
    }

    /** Job đầu danh sách lỗi Storage mãi thì job phía sau vẫn được dọn, kể cả khi mỗi lô chỉ một job. */
    @Test
    void failingSourceDoesNotBlockLaterJobs() throws Exception {
        extraction.set(new AiCallException(Kind.INVALID_JSON, "bad"));
        UUID[] ids = new UUID[3];
        for (int i = 0; i < 3; i++) {
            ids[i] = createJob("tasks.txt", "1. Describe your home.");
            imports.process(ids[i]);
        }
        // Hai job đầu kết thúc cùng lúc: thứ tự vẫn phải đi tiếp được
        jdbc.update("UPDATE import_job SET finished_at = now() - interval '400 days' WHERE job_id IN (?, ?)", ids[0], ids[1]);
        jdbc.update("UPDATE import_job SET finished_at = now() - interval '399 days' WHERE job_id = ?", ids[2]);
        String stuck = jdbc.queryForObject("SELECT files -> 0 ->> 'path' FROM import_job WHERE job_id = ?", String.class,
                ids[0]);
        org.mockito.Mockito.doThrow(new StoragePort.StorageException("down", null)).when(storage)
                .delete(anyString(), org.mockito.ArgumentMatchers.eq(stuck));
        purge.purgeExpired(1);
        assertThat(sourceDeleted(ids[0])).isFalse();
        assertThat(sourceDeleted(ids[1])).isTrue();
        assertThat(sourceDeleted(ids[2])).isTrue();
    }

    /** DI-9: hết hạn giữ tệp thì xoá tệp nguồn; job lỗi không "Xử lý lại" được nữa và nói rõ lý do. */
    @Test
    void jobWhoseSourceFileWasPurgedCannotBeReprocessed() throws Exception {
        extraction.set(new AiCallException(Kind.INVALID_JSON, "bad"));
        UUID jobId = createJob("tasks.txt", "1. Describe your home.");
        imports.process(jobId);
        jdbc.update("UPDATE import_job SET finished_at = now() - interval '91 days' WHERE job_id = ?", jobId);

        // Storage lỗi: chưa coi là đã xoá, vẫn xử lý lại được
        org.mockito.Mockito.doThrow(new StoragePort.StorageException("down", null)).when(storage)
                .delete(anyString(), anyString());
        purge.purgeExpired(1000);
        assertThat(sourceDeleted(jobId)).isFalse();

        org.mockito.Mockito.doNothing().when(storage).delete(anyString(), anyString());
        purge.purgeExpired(1000);
        assertThat(sourceDeleted(jobId)).isTrue();
        mvc.perform(admin(post("/v1/admin/imports/{id}/reprocess", jobId))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("IMPORT_SOURCE_DELETED"));
        assertThat(getJob(jobId).path("status").asText()).isEqualTo("failed");
    }

    private boolean sourceDeleted(UUID jobId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("SELECT source_deleted_at IS NOT NULL FROM import_job WHERE job_id = ?",
                Boolean.class, jobId));
    }

    // ------------------------------------------------------------------ helpers

    private static Map<String, Object> prompt(int order, String text, String topic, String level, int min, int max,
            String note, String source) {
        Map<String, Object> p = new HashMap<>();
        p.put("prompt_text", text);
        p.put("task_type", text.startsWith("Write an email") ? "email" : text.contains("essay") ? "essay" : "paragraph");
        p.put("topic", topic);
        p.put("cefr_level", level);
        p.put("min_words", min);
        p.put("max_words", max);
        p.put("scoring_note", note);
        p.put("scoring_note_source", source);
        p.put("order", order);
        return p;
    }

    private UUID createJob(String fileName, String text) throws Exception {
        return createJob(fileName, text.getBytes(StandardCharsets.UTF_8));
    }

    private UUID createJob(String fileName, byte[] content) throws Exception {
        String path = upload(fileName, content);
        JsonNode job = json(mvc.perform(admin(post("/v1/admin/imports")).contentType(MediaType.APPLICATION_JSON)
                        .content(request(path, fileName)))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.status").value("queued"))
                .andReturn().getResponse().getContentAsString());
        return UUID.fromString(job.path("jobId").asText());
    }

    private String upload(String fileName, byte[] content) {
        String path = "uploads/writing_file/" + admin + "/" + UUID.randomUUID() + "-" + fileName;
        objects.put(StoragePort.IMPORTS_BUCKET + "/" + path, content);
        return path;
    }

    private static String request(String path, String fileName) {
        return JSON.createObjectNode().put("kind", "writing_file").put("objectPath", path).put("fileName", fileName)
                .toString();
    }

    private JsonNode getJob(UUID jobId) throws Exception {
        return json(mvc.perform(admin(get("/v1/admin/imports/{id}", jobId))).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
    }

    private static List<String> codes(JsonNode job) {
        List<String> codes = new ArrayList<>();
        job.path("warnings").forEach(w -> codes.add(w.path("code").asText()));
        return codes;
    }

    private static JsonNode json(String body) throws IOException {
        return JSON.readTree(body);
    }

    private MockHttpServletRequestBuilder admin(MockHttpServletRequestBuilder request) {
        return request.with(jwt().jwt(j -> j.subject(admin.toString())));
    }

    private UUID createAdmin() {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES (?, ?, '{\"full_name\":\"Writing IT\"}')",
                id, "writing-import-" + id + "@example.test");
        jdbc.update("UPDATE users SET role = 'admin', status = 'active' WHERE user_id = ?", id);
        return id;
    }

    private UUID insertBankPrompt(String text, float[] vector) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO question_bank (question_id, question_text, question_type, question_purpose, payload, topic,
                                           cefr_level, status, embedding_vector, embedding_model, created_by)
                VALUES (?, ?, 'email', 'writing_prompt', '{"min_words":40,"max_words":80,"rubric_hint":"x"}'::jsonb, ?,
                        'A2', 'active', ?::vector, 'gemini-embedding-001', ?)
                """, id, text, topic, literal(vector), admin);
        return id;
    }

    /** Vector dày (có nhiễu nhỏ) quanh trục {@code index}: HNSW tìm được, hai trục khác nhau gần như vuông góc. */
    private static float[] vec(int index) {
        double[] v = new double[DIMS];
        double norm = 0;
        for (int i = 0; i < DIMS; i++) {
            v[i] = (i == index % DIMS ? 1 : 0) + NOISE.nextGaussian() * 0.05 / Math.sqrt(DIMS);
            norm += v[i] * v[i];
        }
        float[] out = new float[DIMS];
        for (int i = 0; i < DIMS; i++) {
            out[i] = (float) (v[i] / Math.sqrt(norm));
        }
        return out;
    }

    private static String literal(float[] v) {
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < v.length; i++) {
            sb.append(i == 0 ? "" : ",").append(v[i]);
        }
        return sb.append(']').toString();
    }

    private static byte[] docx(String... paragraphs) throws IOException {
        StringBuilder body = new StringBuilder();
        for (String p : paragraphs) {
            body.append("<w:p><w:r><w:t>").append(p).append("</w:t></w:r></w:p>");
        }
        String xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?><w:document "
                + "xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body>" + body
                + "</w:body></w:document>";
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            zip.putNextEntry(new ZipEntry("word/document.xml"));
            zip.write(xml.getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
        }
        return out.toByteArray();
    }
}
