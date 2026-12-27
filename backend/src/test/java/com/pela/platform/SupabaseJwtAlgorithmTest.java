package com.pela.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.JWSSigner;
import com.nimbusds.jose.crypto.ECDSASigner;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.Curve;
import com.nimbusds.jose.jwk.ECKey;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.ECKeyGenerator;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpServer;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.security.oauth2.resource.servlet.OAuth2ResourceServerAutoConfiguration;
import org.springframework.boot.autoconfigure.security.servlet.SecurityAutoConfiguration;
import org.springframework.boot.autoconfigure.web.servlet.WebMvcAutoConfiguration;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.boot.test.context.runner.WebApplicationContextRunner;
import org.springframework.core.env.PropertySource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.JwtDecoder;

/** API-81: cấu hình thật của backend nhận access token ES256 của Supabase (khoá lấy từ JWKS), không nhận thuật toán khác. */
class SupabaseJwtAlgorithmTest {

    private static final String ISSUER = "https://example.invalid/auth/v1";
    private static final String USER_ID = "5b0c2f0e-6d0b-4a55-9b1c-0f6f6a0f8f11";

    private static ECKey ecKey;
    private static RSAKey rsaKey;
    private static HttpServer jwks;

    @BeforeAll
    static void serveJwks() throws Exception {
        ecKey = new ECKeyGenerator(Curve.P_256).keyID("ec").algorithm(JWSAlgorithm.ES256).generate();
        rsaKey = new RSAKeyGenerator(2048).keyID("rsa").algorithm(JWSAlgorithm.RS256).generate();
        byte[] body = new JWKSet(List.of(ecKey, rsaKey)).toPublicJWKSet().toString().getBytes(StandardCharsets.UTF_8);
        jwks = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        jwks.createContext("/jwks.json", exchange -> {
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            try (var out = exchange.getResponseBody()) {
                out.write(body);
            }
        });
        jwks.start();
    }

    @AfterAll
    static void stop() {
        jwks.stop(0);
    }

    @ParameterizedTest
    @ValueSource(strings = {"application.yml", "application-prod.yml"})
    void acceptsEs256(String config) {
        withDecoder(config, decoder -> assertThat(
                decoder.decode(token(JWSAlgorithm.ES256, "ec", new ECDSASigner(ecKey), ISSUER)).getSubject())
                .isEqualTo(USER_ID));
    }

    @ParameterizedTest
    @ValueSource(strings = {"application.yml", "application-prod.yml"})
    void rejectsOtherAlgorithmsKeysAndIssuers(String config) {
        withDecoder(config, decoder -> {
            ECKey stranger = new ECKeyGenerator(Curve.P_256).keyID("ec").generate();
            for (String token : List.of(
                    token(JWSAlgorithm.RS256, "rsa", new RSASSASigner(rsaKey), ISSUER),
                    token(JWSAlgorithm.HS256, "ec", new MACSigner(new byte[32]), ISSUER),
                    token(JWSAlgorithm.ES256, "ec", new ECDSASigner(stranger), ISSUER),
                    token(JWSAlgorithm.ES256, "ec", new ECDSASigner(ecKey), "https://other.invalid"))) {
                assertThatThrownBy(() -> decoder.decode(token)).isInstanceOf(BadJwtException.class);
            }
        });
    }

    private interface Check {
        void run(JwtDecoder decoder) throws Exception;
    }

    private static void withDecoder(String config, Check check) {
        new WebApplicationContextRunner()
                .withConfiguration(AutoConfigurations.of(WebMvcAutoConfiguration.class,
                        SecurityAutoConfiguration.class, OAuth2ResourceServerAutoConfiguration.class))
                .withInitializer(context -> context.getEnvironment().getPropertySources().addLast(load(config)))
                .withPropertyValues("SUPABASE_JWT_ISSUER=" + ISSUER,
                        "SUPABASE_JWKS_URL=http://localhost:" + jwks.getAddress().getPort() + "/jwks.json")
                .run(context -> check.run(context.getBean(JwtDecoder.class)));
    }

    private static PropertySource<?> load(String config) {
        try {
            return new YamlPropertySourceLoader()
                    .load(config, new FileSystemResource("src/main/resources/" + config)).get(0);
        } catch (java.io.IOException e) {
            throw new java.io.UncheckedIOException(e);
        }
    }

    private static String token(JWSAlgorithm algorithm, String keyId, JWSSigner signer, String issuer)
            throws JOSEException {
        Instant now = Instant.now();
        SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(algorithm).keyID(keyId).build(),
                new JWTClaimsSet.Builder().issuer(issuer).subject(USER_ID)
                        .issueTime(Date.from(now)).expirationTime(Date.from(now.plusSeconds(300))).build());
        jwt.sign(signer);
        return jwt.serialize();
    }
}
