package com.pela.shared.domain.generator;

import java.util.List;
import java.util.Objects;
import java.util.UUID;

/** Câu hỏi đã sinh theo luật (kèm {@code correctAnswer} để lưu phía server hoặc dùng offline). */
public record GeneratedItem(
        int position,
        UUID questionId,
        UUID vocabId,
        QuestionType type,
        McqDirection direction,
        String source,
        String prompt,
        List<String> options,
        String audioUrl,
        String hint,
        Integer answerLength,
        String correctAnswer) {

    public GeneratedItem {
        Objects.requireNonNull(questionId, "questionId must not be null");
        Objects.requireNonNull(vocabId, "vocabId must not be null");
        Objects.requireNonNull(type, "type must not be null");
        Objects.requireNonNull(prompt, "prompt must not be null");
        Objects.requireNonNull(correctAnswer, "correctAnswer must not be null");
        options = List.copyOf(options);
    }

    public GradableQuestionSpec toGradableSpec() {
        return new GradableQuestionSpec(type, direction, options);
    }
}
