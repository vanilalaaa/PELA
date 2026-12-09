package com.pela.onboarding.adapter.in.web;

import com.pela.onboarding.application.port.in.OnboardingStatusUseCase.Status;
import com.pela.onboarding.application.port.in.SurveyUseCase;
import com.pela.onboarding.domain.SurveyAnswers;
import com.pela.onboarding.domain.SurveyQuestion;
import com.pela.shared.adapter.in.web.CurrentUserId;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** UC-02: khảo sát định hướng. */
@RestController
@RequestMapping("/v1/onboarding")
public class OnboardingController {

    private final SurveyUseCase survey;

    public OnboardingController(SurveyUseCase survey) {
        this.survey = survey;
    }

    @GetMapping("/survey")
    public SurveyResponse get(@CurrentUserId UUID userId) {
        var form = survey.survey(userId);
        return new SurveyResponse(form.questions().stream().map(QuestionDto::of).toList(),
                form.answers() == null ? null : AnswersDto.of(form.answers()), StatusDto.of(form.status()));
    }

    @PostMapping("/survey")
    public SubmitResponse submit(@CurrentUserId UUID userId, @Valid @RequestBody AnswersDto request) {
        var outcome = survey.submit(userId, request.toDomain());
        return new SubmitResponse(outcome.orientedLevel() == null ? null : outcome.orientedLevel().name(),
                outcome.nextStep().name().toLowerCase(Locale.ROOT), StatusDto.of(outcome.status()));
    }

    public record SurveyResponse(List<QuestionDto> questions, AnswersDto answers, StatusDto status) {
    }

    public record QuestionDto(UUID questionId, int position, String field, String text,
            List<SurveyQuestion.Option> options, int maxChoices, boolean required) {

        static QuestionDto of(SurveyQuestion q) {
            return new QuestionDto(q.questionId(), q.position(), q.field().key(), q.text(), q.options(),
                    q.maxChoices(), q.required());
        }
    }

    public record AnswersDto(@Size(max = 20) String occupation, @Size(max = 100) String occupationOther,
            @Size(max = 10) List<@Size(max = 30) String> learningGoals,
            @Size(max = 20) List<@Size(max = 30) String> interests, Integer dailyGoalMinutes,
            @Size(max = 2) String selfAssessedLevel) {

        SurveyAnswers toDomain() {
            return new SurveyAnswers(occupation, occupationOther, learningGoals, interests, dailyGoalMinutes,
                    selfAssessedLevel);
        }

        static AnswersDto of(SurveyAnswers a) {
            return new AnswersDto(a.occupation(), a.occupationOther(), a.learningGoals(), a.interests(),
                    a.dailyGoalMinutes(), a.selfAssessedLevel());
        }
    }

    public record StatusDto(String onboardingStatus, String orientedLevel, String cefrLevel) {

        public static StatusDto of(Status s) {
            return new StatusDto(s.step().code(), s.orientedLevel() == null ? null : s.orientedLevel().name(),
                    s.cefrLevel() == null ? null : s.cefrLevel().name());
        }
    }

    public record SubmitResponse(String orientedLevel, String nextStep, StatusDto status) {
    }
}
