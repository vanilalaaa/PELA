package com.pela.writing.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

/** Test vector chung với Vitest: {@code frontend/packages/fixtures/writing-import-cases.json} (UC-19, BR-34). */
class WritingPromptRulesTest {

    private static final Path FIXTURE = Path.of("..", "frontend", "packages", "fixtures", "writing-import-cases.json");

    static Stream<Arguments> cases() throws IOException {
        JsonNode root = new ObjectMapper().readTree(Files.readString(FIXTURE));
        List<String> topics = new ArrayList<>();
        root.path("rules").path("topics").forEach(t -> topics.add(t.asText()));
        List<Arguments> out = new ArrayList<>();
        root.path("cases").forEach(c -> out.add(Arguments.of(c.path("id").asText(), c, topics)));
        return out.stream();
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("cases")
    void matchesSharedVector(String id, JsonNode c, List<String> topics) {
        JsonNode item = c.path("item");
        var draft = new WritingPromptRules.Draft(item.path("text").asText(), item.path("scoringNote").asText(),
                integer(item.path("minWords")), integer(item.path("maxWords")), item.path("topic").asText(),
                item.path("cefrLevel").asText(), item.path("questionType").asText());
        List<WritingPromptRules.Issue> expected = new ArrayList<>();
        c.path("expect").forEach(e -> expected.add(new WritingPromptRules.Issue(e.path("field").asText(),
                e.path("code").asText())));
        assertThat(WritingPromptRules.validate(draft, topics)).as(id).containsExactlyElementsOf(expected);
    }

    /** Như Number.isInteger ở TS: không phải số nguyên → null. */
    private static Integer integer(JsonNode n) {
        return n.isIntegralNumber() ? n.intValue() : null;
    }
}
