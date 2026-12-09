package com.pela.shared.domain.assessment;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Kết quả chấm lại phía server; câu không trả lời tính sai. */
public record AssessmentGrade(int correct, int total, Map<UUID, Boolean> correctByQuestion) {

    public static AssessmentGrade of(List<AssessmentQuestion> questions, Map<UUID, String> answers) {
        Map<UUID, Boolean> byQuestion = new java.util.LinkedHashMap<>();
        int correct = 0;
        for (AssessmentQuestion q : questions) {
            boolean ok = q.isCorrect(answers.get(q.questionId()));
            byQuestion.put(q.questionId(), ok);
            if (ok) {
                correct++;
            }
        }
        return new AssessmentGrade(correct, questions.size(), Map.copyOf(byQuestion));
    }

    /** Điểm 0–100 làm tròn xuống để lưu và hiển thị; so ngưỡng dùng {@link #reaches}. */
    public int scorePercent() {
        return total == 0 ? 0 : correct * 100 / total;
    }

    /** Tỉ lệ đúng >= {@code percent}% (so chính xác, không làm tròn). */
    public boolean reaches(double percent) {
        return total > 0 && correct * 100.0 >= percent * total;
    }
}
