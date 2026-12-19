package com.pela.shared.domain.generator;

import java.util.List;

/** Cấu hình sinh câu hỏi theo luật. */
public record GeneratorConfig(
        List<QuestionType> allowedTypes,
        List<McqDirection> allowedMcqDirections,
        int optionCount,
        int spellingExtraLetters) {

    public static final int DEFAULT_OPTION_COUNT = 4;
    public static final int DEFAULT_SPELLING_EXTRA_LETTERS = 2;
    public static final List<QuestionType> ALL_TYPES = List.of(
            QuestionType.MCQ,
            QuestionType.FILL_BLANK,
            QuestionType.SPELLING,
            QuestionType.LISTEN_CHOOSE);
    public static final List<McqDirection> ALL_MCQ_DIRECTIONS = List.of(
            McqDirection.WORD_TO_MEANING,
            McqDirection.MEANING_TO_WORD);

    public GeneratorConfig {
        allowedTypes = allowedTypes == null ? ALL_TYPES : List.copyOf(allowedTypes);
        allowedMcqDirections = allowedMcqDirections == null ? ALL_MCQ_DIRECTIONS : List.copyOf(allowedMcqDirections);
        if (optionCount < 2) {
            throw new IllegalArgumentException("optionCount must be >= 2");
        }
        if (spellingExtraLetters < 0) {
            throw new IllegalArgumentException("spellingExtraLetters must be >= 0");
        }
    }

    public static GeneratorConfig defaults() {
        return new GeneratorConfig(ALL_TYPES, ALL_MCQ_DIRECTIONS, DEFAULT_OPTION_COUNT, DEFAULT_SPELLING_EXTRA_LETTERS);
    }

    /** Cấu hình cho Placement Test và Level-Up Test: chỉ chọn nghĩa từ tiếng Anh và điền từ vào chỗ trống. */
    public static GeneratorConfig placementAndLevelUp() {
        return new GeneratorConfig(
                List.of(QuestionType.MCQ, QuestionType.FILL_BLANK),
                List.of(McqDirection.WORD_TO_MEANING),
                DEFAULT_OPTION_COUNT,
                DEFAULT_SPELLING_EXTRA_LETTERS);
    }
}
