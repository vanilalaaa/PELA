package com.pela.shared.domain.generator;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;

/**
 * Test vector dùng chung với Vitest: {@code frontend/packages/fixtures/item-generator-cases.json}.
 * Đảm bảo PRNG Mulberry32, FNV-1a, Fisher–Yates, bộ sinh câu hỏi theo luật và bộ chấm đáp án (BR-23)
 * khớp bit-for-bit giữa Java và TypeScript.
 */
class RuleBasedItemGeneratorTest {

    private static final Path FIXTURE = Path.of("..", "frontend", "packages", "fixtures", "item-generator-cases.json");

    private static JsonNode fixture() throws IOException {
        return new ObjectMapper().readTree(Files.readString(FIXTURE));
    }

    private static String nullableText(JsonNode node, String field) {
        JsonNode child = node.get(field);
        return (child == null || child.isNull()) ? null : child.asText();
    }

    private static Integer nullableInt(JsonNode node, String field) {
        JsonNode child = node.get(field);
        return (child == null || child.isNull()) ? null : child.asInt();
    }

    private static List<String> stringList(JsonNode arrayNode) {
        if (arrayNode == null || arrayNode.isNull()) {
            return List.of();
        }
        List<String> list = new ArrayList<>(arrayNode.size());
        for (JsonNode n : arrayNode) {
            list.add(n.asText());
        }
        return list;
    }

    private static VocabEntry parseVocab(JsonNode v) {
        return new VocabEntry(
                UUID.fromString(v.get("vocab_id").asText()),
                v.get("word").asText(),
                v.get("meaning").asText(),
                nullableText(v, "example_sentence"),
                nullableText(v, "audio_url"),
                nullableText(v, "topic"),
                nullableText(v, "cefr_level"));
    }

    private static GeneratedItem parseExpectedItem(JsonNode n) {
        return new GeneratedItem(
                n.get("position").asInt(),
                UUID.fromString(n.get("question_id").asText()),
                UUID.fromString(n.get("vocab_id").asText()),
                QuestionType.fromCode(n.get("type").asText()),
                McqDirection.fromCode(nullableText(n, "direction")),
                nullableText(n, "source"),
                n.get("prompt").asText(),
                stringList(n.get("options")),
                nullableText(n, "audio_url"),
                nullableText(n, "hint"),
                nullableInt(n, "answer_length"),
                n.get("correct_answer").asText());
    }

    private static GeneratorConfig parseConfig(JsonNode c) {
        if (c == null || c.isNull()) {
            return GeneratorConfig.defaults();
        }
        List<QuestionType> types = c.hasNonNull("allowed_types")
                ? stringList(c.get("allowed_types")).stream().map(QuestionType::fromCode).toList()
                : GeneratorConfig.ALL_TYPES;
        List<McqDirection> dirs = c.hasNonNull("allowed_mcq_directions")
                ? stringList(c.get("allowed_mcq_directions")).stream().map(McqDirection::fromCode).toList()
                : GeneratorConfig.ALL_MCQ_DIRECTIONS;
        int optCount = c.hasNonNull("option_count")
                ? c.get("option_count").asInt()
                : GeneratorConfig.DEFAULT_OPTION_COUNT;
        int extraLetters = c.hasNonNull("spelling_extra_letters")
                ? c.get("spelling_extra_letters").asInt()
                : GeneratorConfig.DEFAULT_SPELLING_EXTRA_LETTERS;
        return new GeneratorConfig(types, dirs, optCount, extraLetters);
    }

    @Test
    void versionMatchesFixtureAndInvalidBoundsRejected() throws IOException {
        JsonNode root = fixture();
        assertThat(RuleBasedItemGenerator.GENERATOR_VERSION).isEqualTo(root.get("generator_version").asInt());

        Mulberry32 rng = new Mulberry32(1);
        assertThatThrownBy(() -> rng.nextInt(0)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> rng.nextInt(-5)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> rng.nextInt(Mulberry32.MAX_BOUND + 1)).isInstanceOf(IllegalArgumentException.class);
    }

    @TestFactory
    Stream<DynamicTest> fnv1aCases() throws IOException {
        JsonNode root = fixture();
        List<DynamicTest> tests = new ArrayList<>();
        for (JsonNode c : root.get("fnv1a_cases")) {
            tests.add(DynamicTest.dynamicTest(c.get("id").asText(), () -> assertThat(
                    Mulberry32.fnv1a32(c.get("input").asText()))
                    .isEqualTo(c.get("expected_seed").asInt())));
        }
        return tests.stream();
    }

    @TestFactory
    Stream<DynamicTest> prngCases() throws IOException {
        JsonNode root = fixture();
        List<DynamicTest> tests = new ArrayList<>();
        for (JsonNode c : root.get("prng_cases")) {
            tests.add(DynamicTest.dynamicTest(c.get("id").asText(), () -> {
                int seed = c.get("seed").asInt();

                Mulberry32 rng1 = new Mulberry32(seed);
                List<Long> expectedU32 = new ArrayList<>();
                for (JsonNode u : c.get("expected_uint32")) {
                    expectedU32.add(u.asLong());
                }
                List<Long> actualU32 = new ArrayList<>(expectedU32.size());
                for (int i = 0; i < expectedU32.size(); i++) {
                    actualU32.add(rng1.nextUint32());
                }
                assertThat(actualU32).isEqualTo(expectedU32);

                Mulberry32 rng2 = new Mulberry32(seed);
                List<Integer> actualInts = new ArrayList<>();
                for (JsonNode b : c.get("bounds")) {
                    actualInts.add(rng2.nextInt(b.asInt()));
                }
                List<Integer> expectedInts = new ArrayList<>();
                for (JsonNode n : c.get("expected_ints")) {
                    expectedInts.add(n.asInt());
                }
                assertThat(actualInts).isEqualTo(expectedInts);

                Mulberry32 rng3 = new Mulberry32(seed);
                assertThat(Mulberry32.shuffle(stringList(c.get("shuffle_input")), rng3))
                        .isEqualTo(stringList(c.get("expected_shuffled")));

                assertThat(Mulberry32.deterministicQuestionId(seed, 1).toString())
                        .isEqualTo(c.get("expected_uuid_pos_1").asText());
                assertThat(Mulberry32.deterministicQuestionId(seed, 2).toString())
                        .isEqualTo(c.get("expected_uuid_pos_2").asText());
            }));
        }
        return tests.stream();
    }

    @TestFactory
    Stream<DynamicTest> maskAndSpellableCases() throws IOException {
        JsonNode root = fixture();
        List<DynamicTest> tests = new ArrayList<>();
        for (JsonNode c : root.get("mask_word_cases")) {
            tests.add(DynamicTest.dynamicTest(c.get("id").asText(), () -> assertThat(
                    RuleBasedItemGenerator.maskWordInSentence(
                            nullableText(c, "sentence"),
                            c.get("word").asText()))
                    .isEqualTo(nullableText(c, "expected"))));
        }
        for (JsonNode c : root.get("spellable_cases")) {
            String word = c.get("word").asText();
            tests.add(DynamicTest.dynamicTest("spellable:" + word, () -> assertThat(
                    RuleBasedItemGenerator.isSpellableWord(word))
                    .isEqualTo(c.get("expected").asBoolean())));
        }
        return tests.stream();
    }

    @TestFactory
    Stream<DynamicTest> generationCases() throws IOException {
        JsonNode root = fixture();
        List<VocabEntry> catalogue = new ArrayList<>();
        Map<UUID, VocabEntry> byId = new HashMap<>();
        for (JsonNode vNode : root.get("catalogue")) {
            VocabEntry entry = parseVocab(vNode);
            catalogue.add(entry);
            byId.put(entry.vocabId(), entry);
        }

        List<DynamicTest> tests = new ArrayList<>();
        for (JsonNode c : root.get("generation_cases")) {
            tests.add(DynamicTest.dynamicTest(c.get("id").asText(), () -> {
                int seed = c.get("seed").asInt();
                List<TargetVocab> targets = new ArrayList<>();
                for (JsonNode t : c.get("targets")) {
                    UUID vocabId = UUID.fromString(t.get("vocab_id").asText());
                    targets.add(new TargetVocab(byId.get(vocabId), nullableText(t, "source")));
                }

                List<VocabEntry> pool;
                if (c.hasNonNull("pool_vocab_ids")) {
                    pool = stringList(c.get("pool_vocab_ids")).stream()
                            .map(UUID::fromString)
                            .map(byId::get)
                            .toList();
                } else {
                    pool = catalogue;
                }

                GeneratorConfig cfg = parseConfig(c.get("config"));
                List<GeneratedItem> expected = new ArrayList<>();
                for (JsonNode itemNode : c.get("expected_items")) {
                    expected.add(parseExpectedItem(itemNode));
                }

                List<GeneratedItem> actual = RuleBasedItemGenerator.generateItems(seed, targets, pool, cfg);
                assertThat(actual).isEqualTo(expected);

                List<VocabEntry> reversedPool = new ArrayList<>(pool);
                Collections.reverse(reversedPool);
                assertThat(RuleBasedItemGenerator.generateItems(seed, targets, reversedPool, cfg))
                        .isEqualTo(expected);

                for (GeneratedItem item : actual) {
                    VocabEntry vocab = byId.get(item.vocabId());
                    assertThat(RuleBasedItemGenerator.isPayloadConsistentWithVocab(item.toGradableSpec(), vocab))
                            .isTrue();
                    assertThat(RuleBasedItemGenerator.gradeItemAnswer(
                            item.toGradableSpec(), vocab, item.correctAnswer()))
                            .isTrue();
                }
            }));
        }
        return tests.stream();
    }

    @TestFactory
    Stream<DynamicTest> gradingAndConsistencyCases() throws IOException {
        JsonNode root = fixture();
        Map<UUID, VocabEntry> byId = new HashMap<>();
        for (JsonNode vNode : root.get("catalogue")) {
            VocabEntry entry = parseVocab(vNode);
            byId.put(entry.vocabId(), entry);
        }

        List<DynamicTest> tests = new ArrayList<>();
        for (JsonNode c : root.get("grading_cases")) {
            tests.add(DynamicTest.dynamicTest(c.get("id").asText(), () -> {
                VocabEntry vocab = byId.get(UUID.fromString(c.get("vocab_id").asText()));
                GradableQuestionSpec spec = new GradableQuestionSpec(
                        QuestionType.fromCode(c.get("type").asText()),
                        McqDirection.fromCode(nullableText(c, "direction")),
                        stringList(c.get("options")));
                String userAnswer = nullableText(c, "user_answer");
                assertThat(RuleBasedItemGenerator.gradeItemAnswer(spec, vocab, userAnswer))
                        .isEqualTo(c.get("expected_correct").asBoolean());
                assertThat(RuleBasedItemGenerator.isPayloadConsistentWithVocab(spec, vocab))
                        .isEqualTo(c.get("expected_consistent").asBoolean());
            }));
        }
        return tests.stream();
    }
}
