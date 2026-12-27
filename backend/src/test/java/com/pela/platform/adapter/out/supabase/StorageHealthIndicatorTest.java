package com.pela.platform.adapter.out.supabase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.pela.support.MutableClock;
import java.time.Duration;
import java.time.Instant;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.boot.actuate.health.Status;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class StorageHealthIndicatorTest {

    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final MutableClock clock = new MutableClock(Instant.parse("2026-12-25T01:00:00Z"));
    private final StorageHealthIndicator indicator = new StorageHealthIndicator(
            new SupabaseStorageRestAdapter(builder.build(), "https://sb.test", "secret-key"), clock);

    private static String buckets(String wrongOne) {
        return StorageHealthIndicator.EXPECTED.entrySet().stream()
                .map(e -> "{\"id\":\"%s\",\"public\":%s}".formatted(e.getKey(),
                        e.getKey().equals(wrongOne) != e.getValue()))
                .collect(Collectors.joining(",", "[", "]"));
    }

    @Test
    void upWhenAllBucketsHaveTheRightVisibilityAndResultIsCached() {
        server.expect(requestTo("https://sb.test/storage/v1/bucket")).andExpect(header("apikey", "secret-key"))
                .andRespond(withSuccess(buckets(null), MediaType.APPLICATION_JSON));
        assertThat(indicator.health().getStatus()).isEqualTo(Status.UP);
        assertThat(indicator.health().getStatus()).isEqualTo(Status.UP); // gọi lại ngay không hỏi Supabase
        server.verify();
    }

    @Test
    void privateBucketMadePublicAndMissingBucketAreDown() {
        server.expect(requestTo("https://sb.test/storage/v1/bucket"))
                .andRespond(withSuccess(buckets("avatars"), MediaType.APPLICATION_JSON));
        var health = indicator.health();
        assertThat(health.getStatus()).isEqualTo(Status.DOWN);
        assertThat(health.getDetails().toString()).contains("avatars must be private");

        server.reset();
        server.expect(requestTo("https://sb.test/storage/v1/bucket"))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));
        clock.advance(Duration.ofMinutes(3));
        assertThat(indicator.health().getDetails().toString()).contains("imports is missing");
    }

    @Test
    void storageErrorIsDownWithoutLeakingTheKey() {
        server.expect(requestTo("https://sb.test/storage/v1/bucket")).andRespond(withServerError());
        var health = indicator.health();
        assertThat(health.getStatus()).isEqualTo(Status.DOWN);
        assertThat(health.getDetails().toString()).doesNotContain("secret-key");
    }
}
