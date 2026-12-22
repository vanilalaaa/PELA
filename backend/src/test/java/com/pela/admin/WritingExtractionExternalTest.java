package com.pela.admin;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.admin.adapter.out.extraction.LlmContentExtractionAdapter;
import com.pela.admin.application.port.out.ContentExtractionPort.ExtractedPrompt;
import com.pela.admin.application.port.out.ContentExtractionPort.ExtractionRequest;
import com.pela.admin.domain.WritingSourceFile;
import com.pela.platform.adapter.out.gemini.GeminiLlmAdapter;
import com.pela.shared.application.port.out.PromptTemplatePort;
import com.pela.shared.application.port.out.PromptTemplatePort.PromptTemplate;
import com.pela.shared.application.port.out.SettingsPort;
import jakarta.validation.Validation;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Properties;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * Trích đề Writing bằng Gemini thật với prompt {@code writing_extraction} v1 của V32 (UC-19, ADR 0015).
 * KHÔNG chạy trong {@code ./gradlew build}; chạy bằng {@code ./gradlew externalTest --tests "*WritingExtractionExternalTest"}.
 * Số lượt gọi: đúng 3 (TXT, DOCX, PDF cùng một nội dung), không thử lại. Không in key, không in nội dung tệp.
 */
@Tag("external")
class WritingExtractionExternalTest {

    private static final String BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
    private static final Path MIGRATION = Path.of("../db/migrations/V32__ai_hardening_and_writing_extraction.sql");
    private static final Path SAMPLE_PDF = Path.of("src/test/resources/writing-extraction/sample.pdf");
    private static final List<String> TOPICS = List.of("Daily Life", "Travel", "Food", "Work");
    private static final String DOCUMENT = """
            WRITING PRACTICE - LEVEL A2

            Task 1 (40-60 words): Write an email to your friend about your last weekend.
            Marking: mentions at least two activities and uses the past simple.

            Task 2: Describe your favourite food and explain why you like it.
            """;

    private static LlmContentExtractionAdapter adapter;

    @BeforeAll
    static void setUp() throws IOException {
        String apiKey = config("GEMINI_API_KEY", null);
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("GEMINI_API_KEY is not set (environment or backend/.env)");
        }
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(HttpClient.newHttpClient());
        RestClient client = RestClient.builder().baseUrl(BASE_URL).requestFactory(factory)
                .defaultHeader("x-goog-api-key", apiKey).build();
        ObjectMapper json = new ObjectMapper();
        Map<String, String> raw = Map.of(
                "ai.model.text", json.valueToTree(config("GEMINI_TEXT_MODEL", "gemini-3.8-flash")).toString(),
                "ai.safety.block_threshold", "\"BLOCK_LOW_AND_ABOVE\"",
                "ai.extraction_timeout_ms", "120000");
        SettingsPort settings = key -> Optional.ofNullable(raw.get(key));
        String sql = Files.readString(MIGRATION, StandardCharsets.UTF_8);
        PromptTemplate template = new PromptTemplate("writing_extraction", 1, between(sql, "$system$"),
                between(sql, "$body$"), between(sql, "$json$"), 0.1);
        PromptTemplatePort prompts = name -> Optional.of(template);
        adapter = new LlmContentExtractionAdapter(new GeminiLlmAdapter(client, prompts, settings,
                Validation.buildDefaultValidatorFactory().getValidator(), json), settings);
    }

    @Test
    void extractsTasksFromPlainText() {
        check(adapter.extract(new ExtractionRequest(DOCUMENT.getBytes(StandardCharsets.UTF_8),
                WritingSourceFile.Format.TXT, TOPICS, 50)));
    }

    @Test
    void extractsTasksFromDocx() throws IOException {
        check(adapter.extract(new ExtractionRequest(docx(DOCUMENT.split("\n")), WritingSourceFile.Format.DOCX, TOPICS, 50)));
    }

    @Test
    void extractsTasksFromPdf() throws IOException {
        check(adapter.extract(new ExtractionRequest(Files.readAllBytes(SAMPLE_PDF), WritingSourceFile.Format.PDF, TOPICS,
                50)));
    }

    private static void check(List<ExtractedPrompt> prompts) {
        assertThat(prompts).hasSize(2);
        ExtractedPrompt email = prompts.stream().filter(p -> p.order() == 1).findFirst().orElseThrow();
        assertThat(email.taskType()).isEqualTo("email");
        assertThat(email.cefrLevel()).isEqualTo("A2");
        assertThat(email.minWords()).isEqualTo(40);
        assertThat(email.maxWords()).isEqualTo(60);
        assertThat(email.scoringNoteSource()).isEqualTo("file");
        ExtractedPrompt food = prompts.stream().filter(p -> p.order() == 2).findFirst().orElseThrow();
        assertThat(food.scoringNoteSource()).isEqualTo("ai_suggested");
        assertThat(food.topic()).isIn(TOPICS);
        prompts.forEach(p -> assertThat(p.minWords()).isBetween(20, 300).isLessThan(p.maxWords()));
    }

    private static byte[] docx(String... paragraphs) throws IOException {
        StringBuilder body = new StringBuilder();
        for (String p : paragraphs) {
            body.append("<w:p><w:r><w:t xml:space=\"preserve\">").append(p.replace("&", "&amp;").replace("<", "&lt;"))
                    .append("</w:t></w:r></w:p>");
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

    private static String between(String sql, String tag) {
        int start = sql.indexOf(tag);
        int end = sql.indexOf(tag, start + tag.length());
        if (start < 0 || end < 0) {
            throw new IllegalStateException("Tag " + tag + " not found in " + MIGRATION);
        }
        return sql.substring(start + tag.length(), end);
    }

    private static String config(String name, String fallback) throws IOException {
        String value = System.getenv(name);
        if (value == null || value.isBlank()) {
            String envFile = System.getenv().getOrDefault("PELA_ENV_FILE", ".env");
            Path env = Path.of(envFile);
            if (Files.exists(env)) {
                Properties properties = new Properties();
                try (InputStream in = Files.newInputStream(env)) {
                    properties.load(in);
                }
                value = properties.getProperty(name);
            }
        }
        return value == null || value.isBlank() ? fallback : value.trim();
    }
}
