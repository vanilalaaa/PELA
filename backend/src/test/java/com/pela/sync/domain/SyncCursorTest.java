package com.pela.sync.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class SyncCursorTest {

    private static final Instant AT = Instant.parse("2026-12-03T03:00:00Z");

    @Test
    void roundTripsAndFitsTheContractLimit() {
        SyncCursor full = new SyncCursor(UUID.randomUUID(), "B1", null, "18446744073709551615", 3,
                UUID.randomUUID() + ":" + UUID.randomUUID(), "abcd1234", AT);
        assertThat(SyncCursor.decode(full.encode())).contains(full);
        assertThat(full.encode()).hasSizeLessThanOrEqualTo(500);
        SyncCursor done = new SyncCursor(UUID.randomUUID(), "B1", "12", "40", -1, "", "abcd1234", AT);
        assertThat(SyncCursor.decode(done.encode())).contains(done);
        assertThat(done.finished()).isTrue();
    }

    @Test
    void unreadableCursorIsEmptyInsteadOfAnError() {
        for (String raw : new String[] {"", "1|x", "2|" + UUID.randomUUID() + "|B1||1|0||v|0",
            "1|" + UUID.randomUUID() + "|B1|1; DROP|1|0||v|0"}) {
            assertThat(SyncCursor.decode(Base64.getUrlEncoder().encodeToString(raw.getBytes(StandardCharsets.UTF_8))))
                    .as(raw).isEmpty();
        }
        assertThat(SyncCursor.decode("%%%")).isEmpty();
    }
}
