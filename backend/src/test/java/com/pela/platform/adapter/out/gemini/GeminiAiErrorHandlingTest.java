package com.pela.platform.adapter.out.gemini;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.shared.application.port.out.AiCallException;
import com.pela.shared.application.port.out.AiCallException.Kind;
import com.pela.shared.application.port.out.EmbeddingPort.TaskType;
import com.pela.shared.application.port.out.LlmPort.Attachment;
import com.pela.shared.application.port.out.PromptTemplatePort;
import com.pela.shared.application.port.out.PromptTemplatePort.PromptTemplate;
import com.pela.shared.application.port.out.SettingsPort;
import jakarta.validation.Validation;
import jakarta.validation.constraints.NotBlank;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.http.client.MockClientHttpResponse;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

/** Mock server Gemini cho từng loại lỗi của {@link AiCallException} (AGENTS §6, P15 mục 5). */
class GeminiAiErrorHandlingTest {

    private static final String BASE = "https://gemini.test/v1beta";
    private static final String LLM_URL = BASE + "/models/gemini-test:generateContent";
    private static final String EMBED_URL = BASE + "/models/gemini-embedding-001:embedContent";

    record Answer(@NotBlank String word) {
    }

    private final SettingsPort settings = key -> Optional.ofNullable(Map.of(
            "ai.model.text", "\"gemini-test\"",
            "ai.safety.block_threshold", "\"BLOCK_MEDIUM_AND_ABOVE\"",
            "ai.model.embedding", "\"gemini-embedding-001\"",
            "ai.embedding.dimensions", "768",
            "ai.embedding_timeout_ms", "2000").get(key));
    private final PromptTemplatePort prompts = name -> Optional.of(new PromptTemplate(name, 1, "System", "Body {{x}}",
            null, 0.1));

    private MockRestServiceServer server;
    private GeminiLlmAdapter llm;
    private GeminiEmbeddingAdapter embedding;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl(BASE);
        server = MockRestServiceServer.bindTo(builder).build();
        RestClient client = builder.build();
        llm = new GeminiLlmAdapter(client, prompts, settings, Validation.buildDefaultValidatorFactory().getValidator(),
                new ObjectMapper());
        embedding = new GeminiEmbeddingAdapter(client, settings);
    }

    private AiCallException callLlm(Duration timeout) {
        return catchThrowableOfType(AiCallException.class,
                () -> llm.generateJson("writing_grading", Map.of("x", "1"), Answer.class, timeout));
    }

    private static String error429(String details) {
        return """
                {"error":{"code":429,"status":"RESOURCE_EXHAUSTED","message":"Quota exceeded","details":[%s]}}
                """.formatted(details);
    }

    @Test
    void rateLimitWithRetryInfoCarriesTheSuggestedDelay() {
        server.expect(requestTo(LLM_URL)).andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS)
                .contentType(MediaType.APPLICATION_JSON)
                .body(error429("""
                        {"@type":"type.googleapis.com/google.rpc.QuotaFailure",
                         "violations":[{"quotaId":"GenerateRequestsPerMinutePerProjectPerModel-FreeTier"}]},
                        {"@type":"type.googleapis.com/google.rpc.RetryInfo","retryDelay":"12s"}""")));

        AiCallException e = callLlm(Duration.ofSeconds(2));

        assertThat(e.kind()).isEqualTo(Kind.RATE_LIMITED);
        assertThat(e.retryAfter()).contains(Duration.ofSeconds(12));
        assertThat(e.dailyQuotaExhausted()).isFalse();
    }

    @Test
    void dailyQuotaIsRecognisedFromQuotaFailure() {
        server.expect(requestTo(LLM_URL)).andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS)
                .contentType(MediaType.APPLICATION_JSON)
                .body(error429("""
                        {"@type":"type.googleapis.com/google.rpc.QuotaFailure",
                         "violations":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]}""")));

        AiCallException e = callLlm(Duration.ofSeconds(2));

        assertThat(e.kind()).isEqualTo(Kind.RATE_LIMITED);
        assertThat(e.dailyQuotaExhausted()).isTrue();
    }

    @Test
    void retryAfterHeaderIsUsedWhenBodyHasNoRetryInfo() {
        HttpHeaders headers = new HttpHeaders();
        headers.set("Retry-After", "7");
        server.expect(requestTo(EMBED_URL)).andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS).headers(headers));

        AiCallException e = catchThrowableOfType(AiCallException.class,
                () -> embedding.embed("text", TaskType.RETRIEVAL_DOCUMENT));

        assertThat(e.kind()).isEqualTo(Kind.RATE_LIMITED);
        assertThat(e.retryAfter()).contains(Duration.ofSeconds(7));
    }

    @Test
    void safetyBlockedOutputIsDiscarded() {
        server.expect(requestTo(LLM_URL)).andRespond(withSuccess("""
                {"candidates":[{"finishReason":"SAFETY"}],"usageMetadata":{"promptTokenCount":12}}""",
                MediaType.APPLICATION_JSON));

        assertThat(callLlm(Duration.ofSeconds(2)).kind()).isEqualTo(Kind.SAFETY_BLOCKED);
    }

    @Test
    void outputThatFailsTheSchemaIsInvalidJson() {
        server.expect(requestTo(LLM_URL)).andRespond(withSuccess("""
                {"candidates":[{"content":{"parts":[{"text":"{\\"word\\":\\"\\"}"}]},"finishReason":"STOP"}]}""",
                MediaType.APPLICATION_JSON));

        assertThat(callLlm(Duration.ofSeconds(2)).kind()).isEqualTo(Kind.INVALID_JSON);
    }

    @Test
    void serverErrorIsUpstreamError() {
        server.expect(requestTo(LLM_URL)).andRespond(withServerError());

        assertThat(callLlm(Duration.ofSeconds(2)).kind()).isEqualTo(Kind.UPSTREAM_ERROR);
    }

    @Test
    void slowResponseTimesOut() {
        server.expect(requestTo(LLM_URL)).andRespond(request -> {
            try {
                Thread.sleep(1500);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            return new MockClientHttpResponse("{}".getBytes(StandardCharsets.UTF_8), HttpStatus.OK);
        });

        assertThat(callLlm(Duration.ofMillis(100)).kind()).isEqualTo(Kind.TIMEOUT);
    }

    @Test
    void attachmentsAreSentAsInlineDataBeforeTheText() {
        byte[] pdf = "%PDF-1.7 test".getBytes(StandardCharsets.US_ASCII);
        server.expect(requestTo(LLM_URL))
                .andExpect(jsonPath("$.contents[0].parts[0].inlineData.mimeType").value("application/pdf"))
                .andExpect(jsonPath("$.contents[0].parts[0].inlineData.data")
                        .value(Base64.getEncoder().encodeToString(pdf)))
                .andExpect(jsonPath("$.contents[0].parts[1].text").value("Body 1"))
                .andRespond(withSuccess("""
                        {"candidates":[{"content":{"parts":[{"text":"{\\"word\\":\\"ok\\"}"}]},"finishReason":"STOP"}],
                         "usageMetadata":{"promptTokenCount":300,"candidatesTokenCount":5,"totalTokenCount":305}}""",
                        MediaType.APPLICATION_JSON));

        var result = llm.generateJson("writing_extraction", Map.of("x", "1"),
                List.of(new Attachment("application/pdf", pdf)), Answer.class, Duration.ofSeconds(2));

        assertThat(result.value().word()).isEqualTo("ok");
        server.verify();
    }

    @Test
    void protoDurationsAreParsed() {
        assertThat(GeminiHttp.parseProtoDuration("1.5s")).isEqualTo(Duration.ofMillis(1500));
        assertThat(GeminiHttp.parseProtoDuration("30s")).isEqualTo(Duration.ofSeconds(30));
        assertThat(GeminiHttp.parseProtoDuration("soon")).isNull();
    }

    @Test
    void featureNamesFollowTheTemplate() {
        assertThat(AiCallLog.featureOf("writing_grading")).isEqualTo("grading");
        assertThat(AiCallLog.featureOf("rag_question_generation")).isEqualTo("rag_generate");
        assertThat(AiCallLog.featureOf("writing_extraction")).isEqualTo("extraction");
    }
}
