package com.pela.onboarding.domain;

import com.pela.shared.domain.CefrLevel;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Kiểm tra câu trả lời theo câu khảo sát đang bật và ánh xạ ra cấp định hướng (Onboarding.Survey.Map). */
public final class SurveyPolicy {

    public static final int OCCUPATION_OTHER_MAX = 100;

    private SurveyPolicy() {
    }

    /** Danh sách lỗi {field, message} theo tên trường JSON của request; rỗng = hợp lệ. */
    public static List<Map<String, String>> violations(SurveyAnswers a, List<SurveyQuestion> questions) {
        List<Map<String, String>> errors = new ArrayList<>();
        for (SurveyQuestion q : questions) {
            switch (q.field()) {
                case OCCUPATION -> single(errors, "occupation", a.occupation(), q);
                case DAILY_GOAL_MINUTES -> single(errors, "dailyGoalMinutes",
                        a.dailyGoalMinutes() == null ? null : a.dailyGoalMinutes().toString(), q);
                case SELF_ASSESSED_LEVEL -> single(errors, "selfAssessedLevel", a.selfAssessedLevel(), q);
                case LEARNING_GOALS -> multi(errors, "learningGoals", a.learningGoals(), q);
                case INTERESTS -> multi(errors, "interests", a.interests(), q);
                default -> throw new IllegalStateException();
            }
        }
        if (a.occupationOther() != null && a.occupationOther().length() > OCCUPATION_OTHER_MAX) {
            errors.add(Map.of("field", "occupationOther", "message", "must be at most " + OCCUPATION_OTHER_MAX + " characters"));
        }
        return errors;
    }

    /** Luật khớp đầu tiên theo priority; không luật nào khớp thì A1. */
    public static CefrLevel orientedLevel(SurveyAnswers answers, List<SurveyLevelRule> rules) {
        Map<String, Object> byField = answers.byField();
        return rules.stream()
                .sorted(Comparator.comparingInt(SurveyLevelRule::priority))
                .filter(r -> r.matches(byField))
                .findFirst()
                .flatMap(r -> CefrLevel.parse(r.cefrLevel()))
                .orElse(CefrLevel.A1);
    }

    private static void single(List<Map<String, String>> errors, String field, String value, SurveyQuestion q) {
        if (value == null) {
            if (q.required()) {
                errors.add(Map.of("field", field, "message", "is required"));
            }
        } else if (!q.hasOption(value)) {
            errors.add(Map.of("field", field, "message", "is not a valid option"));
        }
    }

    private static void multi(List<Map<String, String>> errors, String field, List<String> values, SurveyQuestion q) {
        if (values.isEmpty() && q.required()) {
            errors.add(Map.of("field", field, "message", "is required"));
            return;
        }
        if (values.size() > q.maxChoices()) {
            errors.add(Map.of("field", field, "message", "must have at most " + q.maxChoices() + " choices"));
        }
        if (new HashSet<>(values).size() != values.size()) {
            errors.add(Map.of("field", field, "message", "must not contain duplicates"));
        }
        Optional<String> unknown = values.stream().filter(v -> !q.hasOption(v)).findFirst();
        unknown.ifPresent(v -> errors.add(Map.of("field", field, "message", "contains an invalid option")));
    }
}
