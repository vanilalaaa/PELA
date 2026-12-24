package com.pela.writing;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

/** Kiểm tra bộ dữ liệu PER-2 (docs/evaluation/writing-grading/dataset.csv) ngay trong build, không gọi AI. */
class WritingEvaluationDatasetTest {

    @Test
    void everyExpectedExcerptOccursInItsSentence() throws IOException {
        var rows = WritingGradingEvaluationTest.readDataset(Path.of("../docs/evaluation/writing-grading/dataset.csv"));

        // PER-2: 100–150 câu, id không trùng
        assertThat(rows).hasSizeBetween(100, 150);
        assertThat(rows).extracting(WritingGradingEvaluationTest.Row::id).doesNotHaveDuplicates();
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
    @Test
    void gradingPromptIsReadFromItsMigration() throws IOException {
        var prompt = WritingGradingEvaluationTest.promptFromMigration();
        assertThat(prompt.systemText()).startsWith("You are a strict");
        assertThat(prompt.body()).contains("{{prompt_text}}");
        assertThat(new com.fasterxml.jackson.databind.ObjectMapper().readTree(prompt.responseSchema()).has("properties"))
                .isTrue();
    }
}
