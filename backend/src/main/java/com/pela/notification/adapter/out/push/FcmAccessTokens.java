package com.pela.notification.adapter.out.push;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.shared.application.port.out.ClockPort;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.Signature;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

/** Đổi JWT ký bằng khoá service account lấy access token OAuth 2.0 của FCM; giữ lại tới gần lúc hết hạn. */
class FcmAccessTokens {

    private static final String SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
    private static final String GRANT = "urn:ietf:params:oauth:grant-type:jwt-bearer";
    private static final Duration ASSERTION_TTL = Duration.ofHours(1);
    private static final Duration RENEW_BEFORE = Duration.ofMinutes(5);

    private final RestClient client;
    private final FcmServiceAccount account;
    private final ObjectMapper json;
    private final ClockPort clock;
    private String token;
    private Instant renewAt = Instant.MIN;

    FcmAccessTokens(RestClient client, FcmServiceAccount account, ObjectMapper json, ClockPort clock) {
        this.client = client;
        this.account = account;
        this.json = json;
        this.clock = clock;
    }

    synchronized String current() {
        Instant now = clock.now();
        if (token == null || !now.isBefore(renewAt)) {
            MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
            form.add("grant_type", GRANT);
            form.add("assertion", assertion(now));
            JsonNode body = client.post().uri(account.tokenUri()).contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form).retrieve().body(JsonNode.class);
            String value = body == null ? "" : body.path("access_token").asText("");
            if (value.isEmpty()) {
                throw new IllegalStateException("Token endpoint returned no access_token");
            }
            token = value;
            renewAt = now.plusSeconds(body.path("expires_in").asLong(3600)).minus(RENEW_BEFORE);
        }
        return token;
    }

    /** FCM từ chối token: lần sau xin lại. */
    synchronized void invalidate() {
        token = null;
    }

    private String assertion(Instant now) {
        try {
            Map<String, Object> claims = new LinkedHashMap<>();
            claims.put("iss", account.clientEmail());
            claims.put("scope", SCOPE);
            claims.put("aud", account.tokenUri().toString());
            claims.put("iat", now.getEpochSecond());
            claims.put("exp", now.plus(ASSERTION_TTL).getEpochSecond());
            String unsigned = part(Map.of("alg", "RS256", "typ", "JWT")) + "." + part(claims);
            Signature signature = Signature.getInstance("SHA256withRSA");
            signature.initSign(account.privateKey());
            signature.update(unsigned.getBytes(StandardCharsets.US_ASCII));
            return unsigned + "." + Base64.getUrlEncoder().withoutPadding().encodeToString(signature.sign());
        } catch (GeneralSecurityException | JsonProcessingException e) {
            throw new IllegalStateException("Cannot sign the FCM token request", e);
        }
    }

    private String part(Map<String, Object> value) throws JsonProcessingException {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(json.writeValueAsBytes(value));
    }
}
