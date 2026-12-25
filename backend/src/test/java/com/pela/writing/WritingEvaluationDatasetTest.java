package com.pela.writing;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Pattern;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.api.Test;

/** Kiểm tra bộ dữ liệu PER-2 (docs/evaluation/writing-grading/dataset.csv) ngay trong build, không gọi AI. */
class WritingEvaluationDatasetTest {

    @Test
    void everyExpectedExcerptOccursInItsSentence() throws IOException {
        var rows = WritingGradingEvaluationTest.readDataset(WritingGradingEvaluationTest.TEST_SET);

        // PER-2: 100–150 câu, id không trùng
        assertThat(rows).hasSizeBetween(100, 150);
        assertThat(rows).extracting(WritingGradingEvaluationTest.Row::id).doesNotHaveDuplicates();
        assertExcerptsOccur(rows);
    }

    private static void assertExcerptsOccur(List<WritingGradingEvaluationTest.Row> rows) {
        for (var row : rows) {
            assertThat(row.sentence()).isNotBlank();
            for (var expected : row.expected()) {
                assertThat(WritingGradingEvaluationTest.occurrences(row.sentence(), expected.original()).find())
                        .as("'%s' in \"%s\"", expected.original(), row.sentence())
                        .isTrue();
            }
        }
    }

    /** Bài đo PER-2 chỉ chạy khi gọi Gemini thật: kiểm ở đây để không phát hiện lỗi đọc prompt lúc đã tốn hạn mức. */
    @ParameterizedTest
    @ValueSource(ints = {3, 4})
    void gradingPromptIsReadFromItsMigration(int version) throws IOException {
        var prompt = WritingGradingEvaluationTest.promptFromMigration(version);
        assertThat(prompt.systemText()).startsWith("You are a strict");
        assertThat(prompt.body()).contains("{{prompt_text}}");
        assertThat(new com.fasterxml.jackson.databind.ObjectMapper().readTree(prompt.responseSchema()).has("properties"))
                .isTrue();
    }

    /** Bộ dev để chỉnh prompt và ví dụ trong prompt không được trùng bộ test, nếu không số đo PER-2 mất ý nghĩa. */
    @Test
    void devSetAndPromptExamplesStayOutOfTheTestSet() throws IOException {
        var dev = WritingGradingEvaluationTest.readDataset(WritingGradingEvaluationTest.DEV_SET);
        assertExcerptsOccur(dev);
        List<String> test = WritingGradingEvaluationTest.readDataset(WritingGradingEvaluationTest.TEST_SET).stream()
                .map(r -> words(r.sentence())).toList();
        assertThat(dev).extracting(r -> words(r.sentence())).doesNotHaveDuplicates().doesNotContainAnyElementsOf(test);

        String prompt = WritingGradingEvaluationTest.promptFromMigration(4).systemText();
        var quoted = Pattern.compile("\"([^\"]+)\"").matcher(prompt).results().map(m -> words(m.group(1)))
                .filter(q -> q.split(" ").length >= 3).toList();
        assertThat(quoted).isNotEmpty().allSatisfy(q -> {
            assertThat(test).noneMatch(t -> t.contains(q));
            assertThat(dev).noneMatch(d -> words(d.sentence()).contains(q));
        });
    }

    private static String words(String text) {
        return String.join(" ", Arrays.stream(text.toLowerCase().split("[^a-z']+")).filter(w -> !w.isEmpty()).toList());
    }
}
