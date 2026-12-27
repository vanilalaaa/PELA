package com.pela.platform.adapter.out.gemini;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.shared.application.port.out.AiCallException;
import com.pela.shared.application.port.out.AiCallException.Kind;
import java.net.SocketTimeoutException;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeoutException;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientResponseException;

/**
 * Chạy một lời gọi Gemini với timeout và đổi mọi lỗi sang {@link AiCallException}. Chỉ log thao tác,
 * mã HTTP và loại lỗi — không bao giờ log prompt, output hay API key.
 */
final class GeminiHttp {

    private static final Logger log = LoggerFactory.getLogger(GeminiHttp.class);
    private static final ExecutorService EXECUTOR = Executors.newVirtualThreadPerTaskExecutor();
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final int MAX_UPSTREAM_TEXT = 300;

    private GeminiHttp() {
    }

    static <T> T call(String operation, Duration timeout, Supplier<T> request) {
        Future<T> future = EXECUTOR.submit(request::get);
        try {
            return future.get(timeout.toMillis(), java.util.concurrent.TimeUnit.MILLISECONDS);
        } catch (TimeoutException e) {
            future.cancel(true);
            throw failure(operation, Kind.TIMEOUT, "timed out after " + timeout, null);
        } catch (InterruptedException e) {
            future.cancel(true);
            Thread.currentThread().interrupt();
            throw failure(operation, Kind.UPSTREAM_ERROR, "interrupted", e);
        } catch (ExecutionException e) {
            throw translate(operation, e.getCause());
        }
    }

    static AiCallException translate(String operation, Throwable error) {
        if (error instanceof AiCallException ai) {
            return ai;
        }
        if (error instanceof RestClientResponseException http) {
            int status = http.getStatusCode().value();
            Kind kind = status == 429 ? Kind.RATE_LIMITED
                    : status == 408 || status == 504 ? Kind.TIMEOUT
                    : Kind.UPSTREAM_ERROR;
            String upstream = upstreamError(http);
            // Lý do ngắn của Gemini chỉ đi vào message của TTS (Admin cần biết vì sao sinh audio lỗi);
            // các thao tác khác chỉ ghi vào log.
            String message = "HTTP " + status + (upstream.isEmpty() || !operation.equals("tts") ? "" : " - " + upstream);
            log.warn("Gemini {} upstream error: HTTP {} {}", operation, status, upstream);
            if (kind == Kind.RATE_LIMITED) {
                RateLimitHint hint = rateLimitHint(http);
                return new AiCallException(kind, failureMessage(operation, kind, message), http, hint.retryAfter(),
                        hint.daily());
            }
            return failure(operation, kind, message, http);
        }
        if (error instanceof ResourceAccessException io && isTimeout(io)) {
            return failure(operation, Kind.TIMEOUT, "I/O timeout", io);
        }
        return failure(operation, Kind.UPSTREAM_ERROR, error.getClass().getSimpleName(), error);
    }

    static AiCallException failure(String operation, Kind kind, String detail, Throwable cause) {
        return new AiCallException(kind, failureMessage(operation, kind, detail), cause);
    }

    private static String failureMessage(String operation, Kind kind, String detail) {
        String message = "Gemini " + operation + " failed: " + kind;
        // TTS: nêu lý do ngắn để Admin hiểu lỗi (không chứa lời thoại hay key)
        return operation.equals("tts") ? message + " (" + detail + ")" : message;
    }

    /** Gợi ý của Gemini khi 429: thời gian chờ (RetryInfo / Retry-After) và hết hạn mức ngày (quotaId chứa PerDay). */
    record RateLimitHint(Duration retryAfter, boolean daily) {
    }

    static RateLimitHint rateLimitHint(RestClientResponseException http) {
        Duration retryAfter = null;
        boolean daily = false;
        String header = http.getResponseHeaders() == null ? null : http.getResponseHeaders().getFirst("Retry-After");
        if (header != null && header.strip().matches("\\d+")) {
            retryAfter = Duration.ofSeconds(Long.parseLong(header.strip()));
        }
        try {
            String body = http.getResponseBodyAsString();
            JsonNode details = body == null || body.isBlank() ? null : MAPPER.readTree(body).path("error").path("details");
            if (details != null && details.isArray()) {
                for (JsonNode d : details) {
                    String type = d.path("@type").asText("");
                    if (type.endsWith("google.rpc.RetryInfo")) {
                        Duration delay = parseProtoDuration(d.path("retryDelay").asText(""));
                        retryAfter = delay != null ? delay : retryAfter;
                    } else if (type.endsWith("google.rpc.QuotaFailure")) {
                        for (JsonNode v : d.path("violations")) {
                            if (v.path("quotaId").asText("").contains("PerDay")) {
                                daily = true;
                            }
                        }
                    }
                }
            }
        } catch (Exception e) {
            // body lạ: chỉ dùng header nếu có
        }
        return new RateLimitHint(retryAfter, daily);
    }

    /** "12s", "1.5s" → Duration; sai định dạng → null. */
    static Duration parseProtoDuration(String value) {
        if (value == null || !value.matches("\\d+(\\.\\d+)?s")) {
            return null;
        }
        double seconds = Double.parseDouble(value.substring(0, value.length() - 1));
        return Duration.ofMillis(Math.round(seconds * 1000));
    }

    /**
     * Rút {@code error.status: error.message} từ body lỗi của Gemini, cắt ngắn. Không log nguyên body vì lời gọi
     * LLM có thể mang bài viết của người học; key đi qua header nên không nằm trong body.
     */
    static String upstreamError(RestClientResponseException http) {
        String body = http.getResponseBodyAsString();
        if (body == null || body.isBlank()) {
            return "";
        }
        try {
            JsonNode error = MAPPER.readTree(body).path("error");
            String status = error.path("status").asText("");
            String message = error.path("message").asText("");
            String text = (status + " " + message).trim();
            return text.length() > MAX_UPSTREAM_TEXT ? text.substring(0, MAX_UPSTREAM_TEXT) + "..." : text;
        } catch (Exception e) {
            return "(unparseable error body)";
        }
    }

    private static boolean isTimeout(Throwable error) {
        for (Throwable t = error; t != null; t = t.getCause()) {
            if (t instanceof SocketTimeoutException || t instanceof HttpTimeoutException) {
                return true;
            }
        }
        return false;
    }
}
