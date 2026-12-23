package com.pela.notification.adapter.out.push;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.notification.application.port.out.DevicePort;
import com.pela.notification.application.port.out.PushPort;
import com.pela.notification.application.port.out.PushPort.PushMessage;
import com.pela.support.MutableClock;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.http.client.MockClientHttpRequest;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

/** Định dạng gọi FCM HTTP v1, xoá token UNREGISTERED và chọn adapter; không gọi Google thật. */
class FcmPushAdapterTest {

    private static final String TOKEN_URI = "https://oauth.test/token";
    private static final String SEND_URI = "https://fcm.test/v1/projects/pela-test/messages:send";
    private static final Instant NOW = Instant.parse("2026-12-22T03:00:00Z");
    private static final PushMessage MESSAGE = new PushMessage(List.of("tok-1"), "friend_request",
            Map.of("type", "friend_request", "notificationId", "n1", "actorName", "Hà"));

    @TempDir
    Path dir;

    private final ObjectMapper json = new ObjectMapper();
    private final DevicePort devices = mock(DevicePort.class);
    private final MutableClock clock = new MutableClock(NOW);
    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private KeyPair keys;
    private Path file;
    private FcmPushAdapter push;

    @BeforeEach
    void setUp() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        keys = generator.generateKeyPair();
        file = dir.resolve("service-account.json");
        // Khoá sinh ngẫu nhiên cho riêng lần chạy test này
        String pem = "-----BEGIN PRIVATE KEY-----\n" + Base64.getMimeEncoder().encodeToString(keys.getPrivate().getEncoded())
                + "\n-----END PRIVATE KEY-----\n";
        json.writeValue(file.toFile(), Map.of("project_id", "pela-test", "client_email", "push@pela-test.test",
                "private_key", pem, "token_uri", TOKEN_URI));
        push = adapter(Runnable::run);
    }

    private FcmPushAdapter adapter(java.util.concurrent.Executor executor) {
        RestClient client = builder.build();
        FcmServiceAccount account = FcmServiceAccount.load(file, json);
        return new FcmPushAdapter(client, "https://fcm.test", account.projectId(),
                new FcmAccessTokens(client, account, json, clock), devices, json, executor, Duration.ofHours(6));
    }

    private void expectToken(String value) {
        server.expect(once(), requestTo(TOKEN_URI)).andRespond(withSuccess(
                "{\"access_token\":\"" + value + "\",\"expires_in\":3600}", MediaType.APPLICATION_JSON));
    }

    @Test
    void sendsDataOnlyMessageWithSignedServiceAccountToken() throws Exception {
        AtomicReference<String> form = new AtomicReference<>();
        server.expect(once(), requestTo(TOKEN_URI))
                .andExpect(r -> form.set(((MockClientHttpRequest) r).getBodyAsString()))
                .andRespond(withSuccess("{\"access_token\":\"at-1\",\"expires_in\":3600}", MediaType.APPLICATION_JSON));
        server.expect(once(), requestTo(SEND_URI)).andExpect(header("Authorization", "Bearer at-1"))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.message.token").value("tok-1"))
                .andExpect(jsonPath("$.message.data.actorName").value("Hà"))
                .andExpect(jsonPath("$.message.android.priority").value("HIGH"))
                .andExpect(jsonPath("$.message.android.ttl").value("21600s"))
                .andExpect(jsonPath("$.message.notification").doesNotExist())
                .andRespond(withSuccess("{\"name\":\"x\"}", MediaType.APPLICATION_JSON));

        push.send(MESSAGE);

        server.verify();
        verify(devices, never()).clearToken(anyString());
        String assertion = URLDecoder.decode(form.get().split("assertion=")[1], StandardCharsets.UTF_8);
        String[] parts = assertion.split("\\.");
        Signature signature = Signature.getInstance("SHA256withRSA");
        signature.initVerify(keys.getPublic());
        signature.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
        assertThat(signature.verify(Base64.getUrlDecoder().decode(parts[2]))).isTrue();
        JsonNode claims = json.readTree(Base64.getUrlDecoder().decode(parts[1]));
        assertThat(claims.path("aud").asText()).isEqualTo(TOKEN_URI);
        assertThat(claims.path("iat").asLong()).isEqualTo(NOW.getEpochSecond());
    }

    @Test
    void accessTokenIsReusedUntilItIsAboutToExpire() {
        expectToken("at-1");
        server.expect(once(), requestTo(SEND_URI)).andExpect(header("Authorization", "Bearer at-1")).andRespond(ok());
        server.expect(once(), requestTo(SEND_URI)).andExpect(header("Authorization", "Bearer at-1")).andRespond(ok());
        expectToken("at-2");
        server.expect(once(), requestTo(SEND_URI)).andExpect(header("Authorization", "Bearer at-2")).andRespond(ok());

        push.send(MESSAGE);
        push.send(MESSAGE);
        clock.set(NOW.plus(Duration.ofMinutes(56)));
        push.send(MESSAGE);

        server.verify();
    }

    @Test
    void unregisteredTokenIsRemovedAndOtherDevicesStillReceive() {
        expectToken("at-1");
        server.expect(once(), requestTo(SEND_URI)).andRespond(withStatus(HttpStatus.NOT_FOUND)
                .contentType(MediaType.APPLICATION_JSON).body("""
                        {"error":{"code":404,"status":"NOT_FOUND","details":[
                          {"@type":"type.googleapis.com/google.firebase.fcm.v1.FcmError","errorCode":"UNREGISTERED"}]}}"""));
        server.expect(once(), requestTo(SEND_URI)).andExpect(jsonPath("$.message.token").value("tok-2")).andRespond(ok());

        push.send(new PushMessage(List.of("tok-1", "tok-2"), "badge_earned", Map.of("type", "badge_earned")));

        server.verify();
        verify(devices).clearToken("tok-1");
        verify(devices, never()).clearToken("tok-2");
    }

    @Test
    void malformedTokenIsRemoved() {
        expectToken("at-1");
        for (String error : new String[] {
                "\"message\":\"The registration token is not a valid FCM registration token\"",
                "\"details\":[{\"fieldViolations\":[{\"field\":\"message.token\"}]}]"}) {
            server.expect(once(), requestTo(SEND_URI)).andRespond(withStatus(HttpStatus.BAD_REQUEST)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body("{\"error\":{\"status\":\"INVALID_ARGUMENT\"," + error + "}}"));
        }
        push.send(new PushMessage(List.of("bad-1", "bad-2"), "badge_earned", Map.of("type", "badge_earned")));
        server.verify();
        verify(devices).clearToken("bad-1");
        verify(devices).clearToken("bad-2");
    }

    /** Nội dung tin sai hoặc đặt nhầm service account thì mọi token đều lỗi: không được xoá hàng loạt. */
    @Test
    void errorsThatAreNotAboutTheTokenKeepIt() {
        expectToken("at-1");
        server.expect(once(), requestTo(SEND_URI)).andRespond(withStatus(HttpStatus.BAD_REQUEST)
                .contentType(MediaType.APPLICATION_JSON).body("""
                        {"error":{"status":"INVALID_ARGUMENT","message":"Invalid value at 'message.data'",
                          "details":[{"fieldViolations":[{"field":"message.data[0].value"}]}]}}"""));
        server.expect(once(), requestTo(SEND_URI)).andRespond(withStatus(HttpStatus.FORBIDDEN)
                .contentType(MediaType.APPLICATION_JSON).body("""
                        {"error":{"status":"PERMISSION_DENIED","details":[{"errorCode":"SENDER_ID_MISMATCH"}]}}"""));
        push.send(MESSAGE);
        push.send(MESSAGE);
        server.verify();
        verify(devices, never()).clearToken(anyString());
    }

    @Test
    void otherErrorsKeepTheToken() {
        expectToken("at-1");
        server.expect(once(), requestTo(SEND_URI)).andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE).body("busy"));
        server.expect(once(), requestTo(SEND_URI)).andRespond(withStatus(HttpStatus.BAD_REQUEST)
                .contentType(MediaType.APPLICATION_JSON).body("{\"error\":{\"status\":\"INVALID_ARGUMENT\"}}"));

        push.send(MESSAGE);
        push.send(MESSAGE);

        server.verify();
        verify(devices, never()).clearToken(anyString());
    }

    @Test
    void rejectedAccessTokenIsRenewedOnce() {
        expectToken("at-1");
        server.expect(once(), requestTo(SEND_URI)).andRespond(withStatus(HttpStatus.UNAUTHORIZED));
        expectToken("at-2");
        server.expect(once(), requestTo(SEND_URI)).andExpect(header("Authorization", "Bearer at-2")).andRespond(ok());

        push.send(MESSAGE);

        server.verify();
    }

    @Test
    void fullQueueDropsThePushWithoutFailingTheCaller() {
        FcmPushAdapter full = adapter(r -> {
            throw new RejectedExecutionException("full");
        });
        full.send(MESSAGE);
        verify(devices, never()).clearToken(anyString());
    }

    @Test
    void configFallsBackToLoggingWithoutAUsableServiceAccount() throws Exception {
        Path broken = Files.writeString(dir.resolve("broken.json"), "{\"private_key\":\"SECRET-VALUE\"}");
        assertThat(configured("")).isInstanceOf(LoggingPushAdapter.class);
        assertThat(configured(dir.resolve("missing.json").toString())).isInstanceOf(LoggingPushAdapter.class);
        assertThat(configured(broken.toString())).isInstanceOf(LoggingPushAdapter.class);
        assertThat(configured(file.toString())).isInstanceOf(FcmPushAdapter.class);
        assertThatThrownBy(() -> FcmServiceAccount.load(broken, json)).hasNoCause()
                .hasMessageNotContaining("SECRET-VALUE");
        assertThat(FcmServiceAccount.load(file, json).toString()).isEqualTo("FcmServiceAccount[projectId=pela-test]");
    }

    private PushPort configured(String path) {
        return new PushConfig().pushPort(path, "https://fcm.test", Duration.ofHours(6), RestClient.builder(), devices,
                json, clock, new ThreadPoolTaskExecutor());
    }

    private static org.springframework.test.web.client.response.DefaultResponseCreator ok() {
        return withSuccess("{}", MediaType.APPLICATION_JSON);
    }
}
