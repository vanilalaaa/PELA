package com.pela.notification.adapter.out.push;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.notification.application.port.out.DevicePort;
import com.pela.notification.application.port.out.PushPort;
import java.io.IOException;
import java.net.URI;
import java.time.Duration;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.Executor;
import java.util.concurrent.RejectedExecutionException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/**
 * FCM HTTP v1, chỉ Android (SI-4, ADR 0009). Gửi trên luồng nền để thao tác của learner không phải chờ FCM. Tin chỉ có
 * {@code data}: app tự dựng câu theo ngôn ngữ của thiết bị. FCM trả UNREGISTERED hoặc báo token sai dạng thì xoá token;
 * SENDER_ID_MISMATCH thì giữ, vì đặt nhầm service account cũng ra lỗi này với mọi token. Push lỗi không gửi lại:
 * thông báo sự kiện đã có trong hộp thư. Không log token, id hay nội dung.
 */
class FcmPushAdapter implements PushPort {

    private static final Logger log = LoggerFactory.getLogger(FcmPushAdapter.class);
    private static final String UNREGISTERED = "UNREGISTERED";
    private static final String INVALID_ARGUMENT = "INVALID_ARGUMENT";
    private static final int UNAUTHORIZED = 401;

    private final RestClient client;
    private final URI sendUri;
    private final FcmAccessTokens accessTokens;
    private final DevicePort devices;
    private final ObjectMapper json;
    private final Executor executor;
    private final Duration ttl;

    FcmPushAdapter(RestClient client, String baseUrl, String projectId, FcmAccessTokens accessTokens,
            DevicePort devices, ObjectMapper json, Executor executor, Duration ttl) {
        this.client = client;
        this.sendUri = URI.create(baseUrl + "/v1/projects/" + projectId + "/messages:send");
        this.accessTokens = accessTokens;
        this.devices = devices;
        this.json = json;
        this.executor = executor;
        this.ttl = ttl;
    }

    @Override
    public void send(PushMessage message) {
        try {
            executor.execute(() -> message.tokens().forEach(token -> sendOne(token, message)));
        } catch (RejectedExecutionException e) {
            log.warn("Push dropped, queue is full: type={}", message.type());
        }
    }

    private void sendOne(String token, PushMessage message) {
        try {
            try {
                post(token, message);
            } catch (RestClientResponseException e) {
                if (e.getStatusCode().value() != UNAUTHORIZED) {
                    throw e;
                }
                accessTokens.invalidate();
                post(token, message);
            }
        } catch (RestClientResponseException e) {
            JsonNode error = error(e);
            String code = errorCode(error);
            if (UNREGISTERED.equals(code) || INVALID_ARGUMENT.equals(code) && aboutToken(error)) {
                clear(token);
            } else {
                log.warn("FCM rejected a push: type={}, status={}, code={}", message.type(),
                        e.getStatusCode().value(), code);
            }
        } catch (RuntimeException e) {
            log.warn("FCM push failed: type={}, error={}", message.type(), e.getClass().getSimpleName());
        }
    }

    private void post(String token, PushMessage message) {
        Map<String, Object> body = Map.of("message", Map.of("token", token, "data", message.data(),
                "android", Map.of("priority", "HIGH", "ttl", ttl.toSeconds() + "s")));
        client.post().uri(sendUri).headers(h -> h.setBearerAuth(accessTokens.current()))
                .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().toBodilessEntity();
    }

    private void clear(String token) {
        try {
            devices.clearToken(token);
            log.info("Removed an unusable push token");
        } catch (RuntimeException e) {
            log.warn("Could not remove an unusable push token: {}", e.getClass().getSimpleName());
        }
    }

    /** {@code error.details[].errorCode} của FCM; không có thì {@code error.status}. */
    private static String errorCode(JsonNode error) {
        for (JsonNode detail : error.path("details")) {
            if (detail.hasNonNull("errorCode")) {
                return detail.get("errorCode").asText();
            }
        }
        return error.path("status").asText("UNKNOWN");
    }

    private JsonNode error(RestClientResponseException e) {
        try {
            return json.readTree(e.getResponseBodyAsByteArray()).path("error");
        } catch (IOException ex) {
            return json.missingNode();
        }
    }

    /** INVALID_ARGUMENT cũng có thể do nội dung tin sai: chỉ kết luận token hỏng khi FCM nói rõ, kẻo xoá token còn tốt. */
    private static boolean aboutToken(JsonNode error) {
        for (JsonNode detail : error.path("details")) {
            for (JsonNode violation : detail.path("fieldViolations")) {
                if ("message.token".equals(violation.path("field").asText())) {
                    return true;
                }
            }
        }
        return error.path("message").asText("").toLowerCase(Locale.ROOT).contains("registration token");
    }
}
