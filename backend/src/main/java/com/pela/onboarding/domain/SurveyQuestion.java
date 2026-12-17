package com.pela.onboarding.domain;

import java.util.List;
import java.util.UUID;

/** Câu khảo sát do Admin cấu hình; {@code options} là key lựa chọn (giá trị lưu vào learner_profile) kèm văn bản. */
public record SurveyQuestion(UUID questionId, int position, SurveyField field, String text, List<Option> options,
        int maxChoices, boolean required) {

    public SurveyQuestion {
        options = List.copyOf(options);
    }

    public boolean hasOption(String key) {
        return options.stream().anyMatch(o -> o.key().equals(key));
    }

    public record Option(String key, String text) {
    }
}
