package com.pela.roadmap.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.pela.roadmap.domain.LessonGrading.Attempt;
import com.pela.shared.domain.assessment.AssessmentQuestion;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class LessonGradingTest {

    static AssessmentQuestion fill(String word) {
        return new AssessmentQuestion(UUID.randomUUID(), 1, UUID.randomUUID(), "fill_blank", null, "I like ___.",
                List.of(word, "x"), null, null, word, word, "nghia", "I like " + word + ".", null);
    }

    @Test
    void firstTryAccuracyAndThreeConsecutiveWrongIncrementErrorCount() {
        var q1 = fill("apple");
        var q2 = fill("banana");
        var q3 = fill("cherry");
        var q4 = fill("durian");
        var result = LessonGrading.grade(List.of(q1, q2, q3, q4), List.of(
                new Attempt(q1.questionId(), " Apple ", 1),
                new Attempt(q2.questionId(), "x", 1), new Attempt(q2.questionId(), "banana", 2),
                new Attempt(q3.questionId(), "x", 1), new Attempt(q3.questionId(), "y", 2),
                new Attempt(q3.questionId(), "z", 3)), 3);

        assertThat(result.correctFirstTry()).isEqualTo(1);
        assertThat(result.total()).isEqualTo(4);
        assertThat(result.errorVocabIds()).containsExactly(q3.vocabId());
        assertThat(result.wrongItems()).extracting(LessonGrading.WrongItem::questionId)
                .containsExactly(q2.questionId(), q3.questionId(), q4.questionId());
        assertThat(result.wrongItems().get(1).userAnswers()).containsExactly("x", "y", "z");
        // Chỉ q4 chưa qua: q2 đúng ở lần 2, q3 sai đủ 3 lần (BR-21)
        assertThat(result.unresolved()).isEqualTo(1);
    }

    @Test
    void questionsWithoutCorrectAnswerOrEnoughWrongAttemptsAreUnresolved() {
        var q1 = fill("apple");
        var q2 = fill("banana");
        assertThat(LessonGrading.grade(List.of(q1, q2), List.of(), 3).unresolved()).isEqualTo(2);
        assertThat(LessonGrading.grade(List.of(q1, q2), List.of(new Attempt(q1.questionId(), "apple", 1),
                new Attempt(q2.questionId(), "x", 1), new Attempt(q2.questionId(), "y", 2)), 3).unresolved()).isEqualTo(1);
    }

    @Test
    void starBandsUseExactPercentages() {
        List<double[]> bands = List.of(new double[] {100, 5}, new double[] {80, 4}, new double[] {60, 3},
                new double[] {40, 2}, new double[] {20, 1});
        assertThat(LessonGrading.stars(10, 10, bands)).isEqualTo(5);
        assertThat(LessonGrading.stars(8, 10, bands)).isEqualTo(4);
        assertThat(LessonGrading.stars(799, 1000, bands)).isEqualTo(3);
        assertThat(LessonGrading.stars(1, 10, bands)).isZero();
        assertThat(LessonGrading.stars(0, 0, bands)).isZero();
    }
}
