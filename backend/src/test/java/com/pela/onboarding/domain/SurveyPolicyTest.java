package com.pela.onboarding.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.pela.shared.domain.CefrLevel;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class SurveyPolicyTest {

    static SurveyQuestion q(SurveyField f, int max, boolean required, String... keys) {
        return new SurveyQuestion(UUID.randomUUID(), f.ordinal(), f, f.key(),
                java.util.Arrays.stream(keys).map(k -> new SurveyQuestion.Option(k, k)).toList(), max, required);
    }

    static final List<SurveyQuestion> QUESTIONS = List.of(
            q(SurveyField.OCCUPATION, 1, true, "high_school", "university", "working", "other"),
            q(SurveyField.LEARNING_GOALS, 3, true, "school", "certificate", "travel", "work"),
            q(SurveyField.INTERESTS, 10, false, "food", "tech"),
            q(SurveyField.DAILY_GOAL_MINUTES, 1, true, "5", "10", "20", "30"),
            q(SurveyField.SELF_ASSESSED_LEVEL, 1, false, "A1", "A2", "B1", "B2", "C1", "C2"));

    @Test
    void validAnswersPass() {
        var a = new SurveyAnswers("working", null, List.of("work", "travel"), List.of("tech"), 20, "B1");
        assertThat(SurveyPolicy.violations(a, QUESTIONS)).isEmpty();
        var noLevel = new SurveyAnswers("working", null, List.of("work"), List.of(), 5, null);
        assertThat(SurveyPolicy.violations(noLevel, QUESTIONS)).isEmpty();
    }

    @Test
    void invalidAnswersAreReportedPerField() {
        var a = new SurveyAnswers("pilot", null, List.of("school", "certificate", "travel", "work"),
                List.of("tech", "tech"), 15, "Z9");
        assertThat(SurveyPolicy.violations(a, QUESTIONS)).extracting(m -> m.get("field"))
                .contains("occupation", "learningGoals", "interests", "dailyGoalMinutes", "selfAssessedLevel");
        var missing = new SurveyAnswers(null, null, List.of(), List.of(), null, null);
        assertThat(SurveyPolicy.violations(missing, QUESTIONS)).extracting(m -> m.get("field"))
                .containsExactlyInAnyOrder("occupation", "learningGoals", "dailyGoalMinutes");
    }

    @Test
    void firstMatchingRuleByPriorityWins() {
        var rules = List.of(
                new SurveyLevelRule(Map.of(), "A1", 100),
                new SurveyLevelRule(Map.of("self_assessed_level", "B1"), "B1", 4),
                new SurveyLevelRule(Map.of("self_assessed_level", "B1", "learning_goals", "certificate"), "B2", 1));
        var b1 = new SurveyAnswers("working", null, List.of("work"), List.of(), 20, "B1");
        var b1Cert = new SurveyAnswers("working", null, List.of("work", "certificate"), List.of(), 20, "B1");
        var none = new SurveyAnswers("working", null, List.of("work"), List.of(), 20, null);

        assertThat(SurveyPolicy.orientedLevel(b1, rules)).isEqualTo(CefrLevel.B1);
        assertThat(SurveyPolicy.orientedLevel(b1Cert, rules)).isEqualTo(CefrLevel.B2);
        assertThat(SurveyPolicy.orientedLevel(none, rules)).isEqualTo(CefrLevel.A1);
        assertThat(SurveyPolicy.orientedLevel(none, List.of())).isEqualTo(CefrLevel.A1);
    }
}
