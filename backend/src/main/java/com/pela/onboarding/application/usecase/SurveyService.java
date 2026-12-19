package com.pela.onboarding.application.usecase;

import com.pela.identity.application.port.in.LearnerLevelUseCase;
import com.pela.onboarding.application.port.in.OnboardingStatusUseCase;
import com.pela.onboarding.application.port.in.SurveyUseCase;
import com.pela.onboarding.application.port.out.LearnerProfilePort;
import com.pela.onboarding.application.port.out.SurveyPort;
import com.pela.onboarding.domain.SurveyAnswers;
import com.pela.onboarding.domain.SurveyPolicy;
import com.pela.onboarding.domain.SurveyQuestion;
import com.pela.roadmap.application.port.in.LevelProgressUseCase;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.domain.CefrLevel;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class SurveyService implements SurveyUseCase, OnboardingStatusUseCase {

    private final SurveyPort surveys;
    private final LearnerProfilePort profiles;
    private final LearnerLevelUseCase levels;
    private final LevelProgressUseCase levelProgress;
    private final TransactionPort tx;
    private final ClockPort clock;

    public SurveyService(SurveyPort surveys, LearnerProfilePort profiles, LearnerLevelUseCase levels,
            LevelProgressUseCase levelProgress, TransactionPort tx, ClockPort clock) {
        this.surveys = surveys;
        this.profiles = profiles;
        this.levels = levels;
        this.levelProgress = levelProgress;
        this.tx = tx;
        this.clock = clock;
    }

    @Override
    public SurveyForm survey(UUID userId) {
        return new SurveyForm(surveys.activeQuestions(), profiles.answers(userId).orElse(null), status(userId));
    }

    @Override
    public SurveyOutcome submit(UUID userId, SurveyAnswers raw) {
        SurveyAnswers answers = "other".equals(raw.occupation()) ? raw
                : new SurveyAnswers(raw.occupation(), null, raw.learningGoals(), raw.interests(),
                        raw.dailyGoalMinutes(), raw.selfAssessedLevel());
        List<SurveyQuestion> questions = surveys.activeQuestions();
        List<Map<String, String>> errors = SurveyPolicy.violations(answers, questions);
        if (!errors.isEmpty()) {
            throw new ValidationFailedException("VALIDATION_FAILED", "Survey answers are invalid", errors);
        }
        Instant now = clock.now();
        CefrLevel mapped = SurveyPolicy.orientedLevel(answers, surveys.activeRules());
        tx.inTransaction(() -> {
            profiles.save(userId, answers, now);
            CefrLevel oriented = surveys.saveFirstResponse(userId, answers, mapped, now);
            // Onboarding.Survey.SkipRule: định hướng A1 thì xếp A1 luôn, không cần Placement
            if (oriented == CefrLevel.A1 && levels.currentLevel(userId).isEmpty()) {
                levels.setLevel(userId, CefrLevel.A1);
                levelProgress.placeAt(userId, CefrLevel.A1);
            }
            return null;
        });
        Status status = status(userId);
        return new SurveyOutcome(status.orientedLevel(),
                status.step() == Step.PLACEMENT_PENDING ? NextStep.PLACEMENT : NextStep.DONE, status);
    }

    @Override
    public Status status(UUID userId) {
        Optional<CefrLevel> current = levels.currentLevel(userId);
        Optional<CefrLevel> oriented = surveys.orientedLevel(userId);
        Step step = current.isPresent() ? Step.DONE
                : oriented.isPresent() ? Step.PLACEMENT_PENDING : Step.SURVEY_PENDING;
        return new Status(step, oriented.orElse(null), current.orElse(null));
    }
}
