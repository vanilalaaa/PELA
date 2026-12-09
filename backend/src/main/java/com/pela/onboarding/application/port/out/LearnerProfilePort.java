package com.pela.onboarding.application.port.out;

import com.pela.onboarding.domain.SurveyAnswers;
import java.time.Instant;
import java.util.Optional;
import java.util.List;
import java.util.UUID;

/** learner_profile: kết quả khảo sát định hướng (UC-02). */
public interface LearnerProfilePort {

    List<String> interests(UUID userId);

    Optional<SurveyAnswers> answers(UUID userId);

    /** Onboarding.Profile.Store: ghi đè hồ sơ (sửa lại được). */
    void save(UUID userId, SurveyAnswers answers, Instant at);
}
