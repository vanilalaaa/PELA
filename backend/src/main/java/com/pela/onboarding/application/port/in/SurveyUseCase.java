package com.pela.onboarding.application.port.in;

import com.pela.onboarding.domain.SurveyAnswers;
import com.pela.onboarding.domain.SurveyQuestion;
import com.pela.shared.domain.CefrLevel;
import java.util.List;
import java.util.UUID;

/** UC-02: khảo sát định hướng và hồ sơ người học (Onboarding.Survey, Onboarding.Profile). */
public interface SurveyUseCase {

    SurveyForm survey(UUID userId);

    /**
     * Lưu hồ sơ; lần đầu thì ánh xạ ra cấp định hướng. Cấp định hướng A1 → xếp A1 luôn, không cần Placement
     * (Onboarding.Survey.SkipRule). Gửi lại sau đó chỉ sửa hồ sơ, không đổi cấp định hướng (BR-19).
     */
    SurveyOutcome submit(UUID userId, SurveyAnswers answers);

    /** {@code answers} null = chưa khảo sát. */
    record SurveyForm(List<SurveyQuestion> questions, SurveyAnswers answers, OnboardingStatusUseCase.Status status) {
    }

    record SurveyOutcome(CefrLevel orientedLevel, NextStep nextStep, OnboardingStatusUseCase.Status status) {
    }

    enum NextStep {
        PLACEMENT, DONE
    }
}
