package com.pela.onboarding.domain;

import java.util.Optional;

/** Năm câu khảo sát định hướng (Onboarding.Survey.Present), mỗi câu là một cột learner_profile. */
public enum SurveyField {
    OCCUPATION("occupation"),
    LEARNING_GOALS("learning_goals"),
    INTERESTS("interests"),
    DAILY_GOAL_MINUTES("daily_goal_minutes"),
    SELF_ASSESSED_LEVEL("self_assessed_level");

    private final String key;

    SurveyField(String key) {
        this.key = key;
    }

    public String key() {
        return key;
    }

    public static Optional<SurveyField> fromKey(String key) {
        for (SurveyField f : values()) {
            if (f.key.equals(key)) {
                return Optional.of(f);
            }
        }
        return Optional.empty();
    }
}
