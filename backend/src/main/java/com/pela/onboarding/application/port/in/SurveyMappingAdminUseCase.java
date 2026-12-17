package com.pela.onboarding.application.port.in;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Admin.Roadmap.SurveyMapping (AS-3, K27): bảng luật ánh xạ câu trả lời khảo sát → cấp CEFR (survey_level_rule).
 * Luật khớp theo thứ tự trong danh sách; luật cuối là luật mặc định {@code {}}.
 */
public interface SurveyMappingAdminUseCase {

    /** Tối đa số luật trong bảng. */
    int MAX_RULES = 50;

    record Option(String key, String text) {
    }

    record QuestionView(UUID questionId, String fieldKey, String text, List<Option> options, int maxChoices) {
    }

    /** {@code pattern}: fieldKey → key lựa chọn; rỗng = luật mặc định. {@code priority}: 1 = khớp trước. */
    record RuleView(UUID ruleId, Map<String, String> pattern, String cefrLevel, int priority) {
    }

    record MappingView(List<QuestionView> questions, List<RuleView> rules) {
    }

    record RuleInput(Map<String, String> pattern, String cefrLevel) {
    }

    MappingView view();

    /**
     * Thay cả bảng (luật cũ tắt, giữ dòng); ghi nhật ký {@code survey_mapping.update}. Sai → 422 VALIDATION_FAILED,
     * details [{index, field, code}].
     */
    MappingView replace(UUID adminId, List<RuleInput> rules);
}
