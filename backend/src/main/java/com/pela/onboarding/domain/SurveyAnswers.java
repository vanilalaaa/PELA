package com.pela.onboarding.domain;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Câu trả lời khảo sát (= hồ sơ người học, Onboarding.Profile.Store). */
public record SurveyAnswers(String occupation, String occupationOther, List<String> learningGoals,
        List<String> interests, Integer dailyGoalMinutes, String selfAssessedLevel) {

    public SurveyAnswers {
        learningGoals = learningGoals == null ? List.of() : List.copyOf(learningGoals);
        interests = interests == null ? List.of() : List.copyOf(interests);
    }

    /** Giá trị theo field_key để khớp luật ánh xạ: trường một lựa chọn là chuỗi, nhiều lựa chọn là danh sách. */
    public Map<String, Object> byField() {
        Map<String, Object> m = new HashMap<>();
        m.put(SurveyField.OCCUPATION.key(), occupation);
        m.put(SurveyField.LEARNING_GOALS.key(), learningGoals);
        m.put(SurveyField.INTERESTS.key(), interests);
        m.put(SurveyField.DAILY_GOAL_MINUTES.key(), dailyGoalMinutes == null ? null : dailyGoalMinutes.toString());
        m.put(SurveyField.SELF_ASSESSED_LEVEL.key(), selfAssessedLevel);
        return m;
    }
}
