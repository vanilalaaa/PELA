package com.pela.onboarding.domain;

import java.util.Map;

/**
 * Một dòng bảng ánh xạ khảo sát → CEFR (Onboarding.Survey.Map, AS-3). {@code pattern}: field_key → key lựa chọn;
 * trường nhiều lựa chọn khớp khi đã chọn giá trị đó; pattern rỗng là luật mặc định.
 */
public record SurveyLevelRule(Map<String, String> pattern, String cefrLevel, int priority) {

    public SurveyLevelRule {
        pattern = Map.copyOf(pattern);
    }

    public boolean matches(Map<String, Object> answers) {
        for (Map.Entry<String, String> e : pattern.entrySet()) {
            Object value = answers.get(e.getKey());
            boolean ok = value instanceof java.util.Collection<?> list
                    ? list.contains(e.getValue())
                    : e.getValue().equals(value);
            if (!ok) {
                return false;
            }
        }
        return true;
    }
}
