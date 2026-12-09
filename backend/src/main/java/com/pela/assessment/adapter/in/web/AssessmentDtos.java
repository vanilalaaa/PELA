package com.pela.assessment.adapter.in.web;

import com.pela.shared.domain.assessment.AssessmentQuestion;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** DTO dùng chung cho bài kiểm tra online; câu hỏi không kèm đáp án. */
public final class AssessmentDtos {

    private AssessmentDtos() {
    }

    public record QuestionDto(UUID questionId, int position, String type, String prompt, List<String> options,
            String hint, Integer answerLength) {

        static List<QuestionDto> of(List<AssessmentQuestion> questions) {
            return questions.stream().map(q -> new QuestionDto(q.questionId(), q.position(), q.type(), q.prompt(),
                    q.options(), q.hint(), q.answerLength())).toList();
        }
    }

    public record AnswerDto(UUID answerId, @NotNull UUID questionId, @Size(max = 200) String answer) {
    }

    public record SubmitRequest(@NotNull @Size(max = 100) List<@Valid AnswerDto> answers) {

        Map<UUID, String> answerMap() {
            Map<UUID, String> m = new HashMap<>();
            answers.forEach(a -> m.put(a.questionId(), a.answer()));
            return m;
        }

        Map<UUID, UUID> answerIds() {
            Map<UUID, UUID> m = new HashMap<>();
            answers.stream().filter(a -> a.answerId() != null).forEach(a -> m.put(a.questionId(), a.answerId()));
            return m;
        }
    }
}
