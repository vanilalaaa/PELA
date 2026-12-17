package com.pela.assessment.adapter.out.persistence;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.shared.domain.assessment.AssessmentQuestion;
import java.util.List;

/** JSON của cột questions (jsonb) và answer_log. */
final class AssessmentJson {

    private static final ObjectMapper JSON = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    private AssessmentJson() {
    }

    static String write(Object value) {
        try {
            return JSON.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException("Cannot serialize assessment JSON", e);
        }
    }

    static List<AssessmentQuestion> questions(String json) {
        try {
            return JSON.readValue(json, new TypeReference<List<AssessmentQuestion>>() { });
        } catch (Exception e) {
            throw new IllegalStateException("Invalid assessment questions JSON", e);
        }
    }
}
