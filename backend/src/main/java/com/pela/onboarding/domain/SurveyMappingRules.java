package com.pela.onboarding.domain;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;

/** Kiểm bảng luật ánh xạ khảo sát (AS-3, K27) trước khi Admin lưu. */
public final class SurveyMappingRules {

    static final Set<String> LEVELS = Set.of("A1", "A2", "B1", "B2", "C1", "C2");

    private SurveyMappingRules() {
    }

    /** @param index vị trí luật; null = lỗi của cả bảng */
    public record Issue(Integer index, String field, String code) {
    }

    public record Rule(Map<String, String> pattern, String cefrLevel) {
    }

    public static List<Issue> validate(List<Rule> rules, List<SurveyQuestion> questions, int maxRules) {
        List<Issue> out = new ArrayList<>();
        if (rules == null || rules.isEmpty()) {
            out.add(new Issue(null, "rules", "DEFAULT_RULE_REQUIRED"));
            return out;
        }
        if (rules.size() > maxRules) {
            out.add(new Issue(null, "rules", "TOO_MANY_RULES"));
        }
        Set<Map<String, String>> seen = new HashSet<>();
        int defaults = 0;
        for (int i = 0; i < rules.size(); i++) {
            Rule r = rules.get(i);
            Map<String, String> pattern = r.pattern() == null ? Map.of() : new TreeMap<>(r.pattern());
            if (r.cefrLevel() == null || !LEVELS.contains(r.cefrLevel())) {
                out.add(new Issue(i, "cefrLevel", "CEFR_INVALID"));
            }
            for (var e : pattern.entrySet()) {
                Optional<SurveyQuestion> q = questions.stream()
                        .filter(x -> x.field().key().equals(e.getKey())).findFirst();
                if (q.isEmpty()) {
                    out.add(new Issue(i, "pattern." + e.getKey(), "UNKNOWN_FIELD"));
                } else if (e.getValue() == null || !q.get().hasOption(e.getValue())) {
                    out.add(new Issue(i, "pattern." + e.getKey(), "UNKNOWN_OPTION"));
                }
            }
            if (!seen.add(pattern)) {
                out.add(new Issue(i, "pattern", "DUPLICATE_PATTERN"));
            }
            if (pattern.isEmpty()) {
                defaults++;
                if (i != rules.size() - 1) {
                    out.add(new Issue(i, "pattern", "DEFAULT_RULE_NOT_LAST"));
                }
            }
        }
        if (defaults == 0) {
            out.add(new Issue(null, "rules", "DEFAULT_RULE_REQUIRED"));
        }
        return out;
    }
}
