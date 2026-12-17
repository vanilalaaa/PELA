package com.pela.shared.domain.generator;

import java.util.List;
import java.util.Objects;

/** Thông tin tối thiểu của câu hỏi để chấm đáp án thô và kiểm tra tính nhất quán với bản ghi {@code vocabulary}. */
public record GradableQuestionSpec(
        QuestionType type,
        McqDirection direction,
        List<String> options) {

    public GradableQuestionSpec {
        Objects.requireNonNull(type, "type must not be null");
        options = options == null ? List.of() : List.copyOf(options);
    }
}
