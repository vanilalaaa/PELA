package com.pela.shared.domain.generator;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.shared.domain.generator.ChallengeComposer.DueVocab;
import com.pela.shared.domain.generator.ChallengeComposer.Mode;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Test vector dùng chung với Vitest: {@code frontend/packages/fixtures/challenge-compose-cases.json}. */
class ChallengeComposerTest {

    private static final Path FIXTURE = Path.of("..", "frontend", "packages", "fixtures", "challenge-compose-cases.json");

    private static List<UUID> ids(JsonNode array) {
        List<UUID> list = new ArrayList<>();
        array.forEach(n -> list.add(UUID.fromString(n.asText())));
        return list;
    }

    @Test
    void matchesSharedFixture() throws Exception {
        JsonNode cases = new ObjectMapper().readTree(Files.readString(FIXTURE)).get("cases");
        assertThat(cases.size()).isPositive();
        for (JsonNode c : cases) {
            JsonNode in = c.get("input");
            List<DueVocab> due = new ArrayList<>();
            in.get("due").forEach(d -> due.add(new DueVocab(UUID.fromString(d.get("vocab_id").asText()),
                    d.get("weak").asBoolean())));
            var result = ChallengeComposer.compose(in.get("seed").asInt(), in.get("size").asInt(),
                    Mode.valueOf(in.get("mode").asText().toUpperCase(Locale.ROOT)), due, ids(in.get("other_pool")),
                    ids(in.get("new_vocab")), in.has("learned_vocab") ? ids(in.get("learned_vocab")) : List.of());
            List<String> actual = result.stream().map(t -> t.vocabId() + "/" + t.source()).toList();
            List<String> expected = new ArrayList<>();
            c.get("expected").forEach(e -> expected.add(e.get("vocab_id").asText() + "/" + e.get("source").asText()));
            assertThat(actual).as(c.get("name").asText()).isEqualTo(expected);
        }
    }
}
