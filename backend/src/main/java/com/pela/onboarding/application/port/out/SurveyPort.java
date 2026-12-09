package com.pela.onboarding.application.port.out;

import com.pela.onboarding.domain.SurveyAnswers;
import com.pela.onboarding.domain.SurveyLevelRule;
import com.pela.onboarding.domain.SurveyQuestion;
import com.pela.shared.domain.CefrLevel;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** survey_question, survey_level_rule, survey_response. */
public interface SurveyPort {

    /** Câu đang bật và có field_key, theo position. */
    List<SurveyQuestion> activeQuestions();

    List<SurveyLevelRule> activeRules();

    Optional<CefrLevel> orientedLevel(UUID userId);

    /** Lưu kết quả định hướng lần đầu; đã có thì giữ nguyên. Trả cấp định hướng đang lưu. */
    CefrLevel saveFirstResponse(UUID userId, SurveyAnswers answers, CefrLevel orientedLevel, Instant at);
}
