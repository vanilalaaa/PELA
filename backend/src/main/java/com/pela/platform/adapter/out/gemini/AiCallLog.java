package com.pela.platform.adapter.out.gemini;

import com.fasterxml.jackson.databind.JsonNode;
import com.pela.shared.application.port.out.AiCallException;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Một dòng log cho mỗi lần gọi AI: chức năng, model, độ trễ, số token (usageMetadata), kết quả hoặc loại lỗi. Không
 * bao giờ ghi prompt, output, bài viết của learner, PII hay API key.
 */
final class AiCallLog {

    /** Chức năng theo prompt_template; template khác thì ghi chính tên template. */
    private static final Map<String, String> FEATURE_BY_TEMPLATE = Map.of(
            "writing_grading", "grading",
            "rag_question_generation", "rag_generate",
            "writing_extraction", "extraction");

    static final String EMBEDDING = "embedding";
    static final String TTS = "tts";

    private static final Logger log = LoggerFactory.getLogger(AiCallLog.class);

    private AiCallLog() {
    }

    static String featureOf(String templateName) {
        return FEATURE_BY_TEMPLATE.getOrDefault(templateName, templateName);
    }

    static long start() {
        return System.nanoTime();
    }

    static void ok(String feature, String model, long startNanos, JsonNode response) {
        JsonNode usage = response == null ? null : response.path("usageMetadata");
        log.info("AI call: feature={}, model={}, latencyMs={}, promptTokens={}, outputTokens={}, totalTokens={}, outcome=ok",
                feature, model, elapsedMs(startNanos), tokens(usage, "promptTokenCount"),
                tokens(usage, "candidatesTokenCount"), tokens(usage, "totalTokenCount"));
    }

    static void failed(String feature, String model, long startNanos, JsonNode response, AiCallException e) {
        JsonNode usage = response == null ? null : response.path("usageMetadata");
        log.warn("AI call: feature={}, model={}, latencyMs={}, promptTokens={}, outputTokens={}, totalTokens={}, "
                        + "outcome={}{}", feature, model, elapsedMs(startNanos), tokens(usage, "promptTokenCount"),
                tokens(usage, "candidatesTokenCount"), tokens(usage, "totalTokenCount"), e.kind(),
                e.dailyQuotaExhausted() ? " (daily quota)" : "");
    }

    private static long elapsedMs(long startNanos) {
        return (System.nanoTime() - startNanos) / 1_000_000;
    }

    private static String tokens(JsonNode usage, String field) {
        return usage == null || !usage.hasNonNull(field) ? "-" : usage.get(field).asText();
    }
}
