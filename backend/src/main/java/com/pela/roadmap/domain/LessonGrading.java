package com.pela.roadmap.domain;

import com.pela.shared.domain.assessment.AssessmentQuestion;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Chấm lại một phiên Lesson từ mọi lần trả lời (BR-23). Độ chính xác tính sao = câu đúng ngay lần đầu ÷ tổng câu hỏi
 * (BR-16; câu không trả lời tính sai). BR-21: sai liên tiếp {@code maxIncorrect} lần từ đầu thì câu tính là qua và
 * từ bị tăng error_count. Câu chưa đúng lần nào và chưa đủ {@code maxIncorrect} lần sai là câu chưa qua
 * ({@link Result#unresolved}): phiên còn câu như vậy chưa hoàn thành.
 */
public final class LessonGrading {

    private LessonGrading() {
    }

    public record Attempt(UUID questionId, String answer, int attemptNo) {
    }

    public record GradedAttempt(Attempt attempt, AssessmentQuestion question, boolean correct) {
    }

    public record WrongItem(UUID questionId, UUID vocabId, String type, String prompt, List<String> options,
            String correctAnswer, List<String> userAnswers) {
    }

    public record Result(int correctFirstTry, int total, Set<UUID> errorVocabIds, List<WrongItem> wrongItems,
            List<GradedAttempt> graded, int unresolved) {
    }

    public static Result grade(List<AssessmentQuestion> questions, List<Attempt> attempts, int maxIncorrect) {
        Map<UUID, List<Attempt>> byQuestion = new java.util.HashMap<>();
        for (Attempt a : attempts) {
            byQuestion.computeIfAbsent(a.questionId(), k -> new ArrayList<>()).add(a);
        }
        int correct = 0;
        int unresolved = 0;
        Set<UUID> errors = new LinkedHashSet<>();
        List<WrongItem> wrong = new ArrayList<>();
        List<GradedAttempt> graded = new ArrayList<>();
        for (AssessmentQuestion q : questions) {
            List<Attempt> list = new ArrayList<>(byQuestion.getOrDefault(q.questionId(), List.of()));
            list.sort(Comparator.comparingInt(Attempt::attemptNo));
            int leadingWrong = 0;
            boolean seenCorrect = false;
            boolean firstCorrect = false;
            List<String> answers = new ArrayList<>();
            for (int i = 0; i < list.size(); i++) {
                Attempt a = list.get(i);
                boolean ok = q.isCorrect(a.answer());
                graded.add(new GradedAttempt(a, q, ok));
                answers.add(a.answer());
                if (i == 0) {
                    firstCorrect = ok;
                }
                if (ok) {
                    seenCorrect = true;
                } else if (!seenCorrect) {
                    leadingWrong++;
                }
            }
            if (firstCorrect) {
                correct++;
            } else {
                wrong.add(new WrongItem(q.questionId(), q.vocabId(), q.type(), q.prompt(), q.options(),
                        q.correctAnswer(), answers));
            }
            if (leadingWrong >= maxIncorrect) {
                errors.add(q.vocabId());
            } else if (!seenCorrect) {
                unresolved++;
            }
        }
        return new Result(correct, questions.size(), errors, wrong, graded, unresolved);
    }

    /** BR-16: bậc sao theo % đúng (không làm tròn). */
    public static int stars(int correct, int total, List<double[]> bands) {
        if (total <= 0) {
            return 0;
        }
        double pct = 100.0 * Math.min(Math.max(correct, 0), total) / total;
        int best = 0;
        double bestMin = Double.NEGATIVE_INFINITY;
        for (double[] b : bands) {
            if (pct >= b[0] && b[0] > bestMin) {
                best = (int) b[1];
                bestMin = b[0];
            }
        }
        return Math.min(5, best);
    }
}
