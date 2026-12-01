package com.pela.srs.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;

/** Test vector chung với Vitest: {@code frontend/packages/fixtures/sm2-cases.json} (đọc trực tiếp file). */
class Sm2CalculatorTest {

    private static final Path FIXTURE = Path.of("..", "frontend", "packages", "fixtures", "sm2-cases.json");

    private static JsonNode fixture() throws IOException {
        return new ObjectMapper().readTree(Files.readString(FIXTURE));
    }

    static Sm2Parameters params(JsonNode p) {
        return new Sm2Parameters(
                p.get("initial_easiness_factor").asDouble(),
                p.get("min_easiness_factor").asDouble(),
                p.get("quality_correct").asInt(),
                p.get("quality_wrong").asInt(),
                p.get("failures_before_reinforcement").asInt(),
                p.get("first_intervals_days").get(0).asInt(),
                p.get("first_intervals_days").get(1).asInt(),
                p.get("weak_graduation_easiness_factor").asDouble(),
                p.get("weak_error_count").asInt());
    }

    private static Sm2State state(JsonNode s) {
        return new Sm2State(
                s.get("easiness_factor").asDouble(),
                s.get("repetitions").asInt(),
                s.get("interval_days").asInt(),
                s.get("consecutive_failures").asInt(),
                s.get("needs_reinforcement").asBoolean(),
                s.get("error_count").asInt());
    }

    @TestFactory
    Stream<DynamicTest> reviewCases() throws IOException {
        JsonNode root = fixture();
        Sm2Parameters p = params(root.get("params"));
        List<DynamicTest> tests = new ArrayList<>();
        for (JsonNode c : root.get("cases")) {
            tests.add(DynamicTest.dynamicTest(c.get("id").asText(), () -> {
                Sm2State s = state(c.get("initial"));
                for (JsonNode r : c.get("reviews")) {
                    s = Sm2Calculator.apply(s, r.get("correct").asBoolean(), p);
                }
                assertThat(s).isEqualTo(state(c.get("expected")));
            }));
        }
        assertThat(tests).hasSizeGreaterThanOrEqualTo(9);
        return tests.stream();
    }

    @TestFactory
    Stream<DynamicTest> graduationCases() throws IOException {
        JsonNode root = fixture();
        Sm2Parameters p = params(root.get("params"));
        List<DynamicTest> tests = new ArrayList<>();
        for (JsonNode c : root.get("graduation_cases")) {
            tests.add(DynamicTest.dynamicTest(c.get("id").asText(), () -> assertThat(
                    Sm2Calculator.graduationEf(c.get("error_count").asInt(), p))
                    .isEqualTo(c.get("expected_easiness_factor").asDouble())));
        }
        return tests.stream();
    }

    @TestFactory
    Stream<DynamicTest> weakCases() throws IOException {
        JsonNode root = fixture();
        Sm2Parameters p = params(root.get("params"));
        List<DynamicTest> tests = new ArrayList<>();
        for (JsonNode c : root.get("weak_cases")) {
            tests.add(DynamicTest.dynamicTest(c.get("id").asText(), () -> {
                Sm2State s = state(c.get("initial"));
                for (JsonNode r : c.get("reviews")) {
                    s = Sm2Calculator.apply(s, r.get("correct").asBoolean(), p);
                }
                boolean reviewed = c.get("reviewed").asBoolean() || !c.get("reviews").isEmpty();
                assertThat(Sm2Calculator.isWeak(s, reviewed, p)).isEqualTo(c.get("expected_weak").asBoolean());
            }));
        }
        assertThat(tests).hasSizeGreaterThanOrEqualTo(5);
        return tests.stream();
    }

    @TestFactory
    Stream<DynamicTest> nextReviewDateCases() throws IOException {
        List<DynamicTest> tests = new ArrayList<>();
        for (JsonNode c : fixture().get("next_review_date_cases")) {
            tests.add(DynamicTest.dynamicTest(c.get("id").asText(), () -> assertThat(Sm2Calculator.nextReviewDate(
                    LocalDate.parse(c.get("local_date").asText()), c.get("interval_days").asInt()))
                    .isEqualTo(LocalDate.parse(c.get("expected").asText()))));
        }
        return tests.stream();
    }

    @Test
    void statusFollowsLifecycle() {
        Sm2Parameters p = new Sm2Parameters(2.5, 1.3, 5, 2, 3, 1, 6, 2.18, 2);
        Sm2State wrong = Sm2Calculator.apply(Sm2Calculator.initial(p), false, p);
        assertThat(Sm2Calculator.nextStatus(CardStatus.NEW, wrong, false)).isEqualTo(CardStatus.LEARNING);
        assertThat(Sm2Calculator.nextStatus(CardStatus.REVIEW, wrong, false)).isEqualTo(CardStatus.LAPSED);
        assertThat(Sm2Calculator.nextStatus(CardStatus.MASTERED, wrong, false)).isEqualTo(CardStatus.LAPSED);
        Sm2State right = Sm2Calculator.apply(Sm2Calculator.initial(p), true, p);
        assertThat(Sm2Calculator.nextStatus(CardStatus.NEW, right, true)).isEqualTo(CardStatus.REVIEW);
        assertThat(Sm2Calculator.nextStatus(CardStatus.REVIEW, new Sm2State(2.9, 5, 49, 0, false, 0), true))
                .isEqualTo(CardStatus.MASTERED);
    }
}
