package com.pela.roadmap.adapter.in.web;

import com.pela.roadmap.application.port.in.FinalTestUseCase;
import com.pela.roadmap.application.port.in.FinalTestUseCase.AttemptHistory;
import com.pela.roadmap.application.port.in.FinalTestUseCase.FinalTestResult;
import com.pela.shared.adapter.in.web.CurrentUserId;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.domain.assessment.AssessmentQuestion;
import com.pela.shared.domain.generator.QuestionType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** UC-07: Final Test của Topic (Offline.OnlineOnly - không có bản offline). */
@RestController
@RequestMapping("/v1/topics/{topicId}/final-test")
public class FinalTestController {

    private final FinalTestUseCase finalTests;
    private final ClockPort clock;

    public FinalTestController(FinalTestUseCase finalTests, ClockPort clock) {
        this.finalTests = finalTests;
        this.clock = clock;
    }

    @PostMapping("/start")
    public StartResponse start(@CurrentUserId UUID userId, @PathVariable UUID topicId) {
        var s = finalTests.start(userId, topicId);
        return new StartResponse(s.attemptId(), s.topicId(), s.unlockCycle(), s.attemptNumber(), s.attemptsAllowed(),
                s.questions().stream().map(q -> new QuestionDto(q.questionId(), q.position(), q.vocabId(), q.type(),
                        q.prompt(), q.options(), q.hint(), q.answerLength(), audioUrl(q))).toList(),
                s.deadlineAt(), clock.now(), s.resumed());
    }

    @PostMapping("/{attemptId}/submit")
    public FinalTestResult submit(@CurrentUserId UUID userId, @PathVariable UUID topicId, @PathVariable UUID attemptId,
            @Valid @RequestBody SubmitRequest request) {
        Map<UUID, String> answers = new HashMap<>();
        Map<UUID, UUID> answerIds = new HashMap<>();
        request.answers().forEach(a -> {
            answers.put(a.questionId(), a.answer());
            if (a.answerId() != null) {
                answerIds.put(a.questionId(), a.answerId());
            }
        });
        return finalTests.submit(userId, topicId, attemptId, answers, answerIds);
    }

    @GetMapping("/{attemptId}/result")
    public FinalTestResult result(@CurrentUserId UUID userId, @PathVariable UUID topicId, @PathVariable UUID attemptId) {
        return finalTests.result(userId, topicId, attemptId);
    }

    @GetMapping("/attempts")
    public AttemptHistory attempts(@CurrentUserId UUID userId, @PathVariable UUID topicId) {
        return finalTests.attempts(userId, topicId);
    }

    /** API-63: chỉ câu nghe có audio; audio của dạng câu khác sẽ lộ đáp án. */
    private static String audioUrl(AssessmentQuestion q) {
        return QuestionType.LISTEN_CHOOSE.code().equals(q.type()) ? q.audioUrl() : null;
    }

    /** Câu hỏi không kèm đáp án (BR-23). */
    public record QuestionDto(UUID questionId, int position, UUID vocabId, String type, String prompt,
            List<String> options, String hint, Integer answerLength, String audioUrl) {
    }

    public record StartResponse(UUID attemptId, UUID topicId, int unlockCycle, int attemptNumber, int attemptsAllowed,
            List<QuestionDto> questions, Instant deadlineAt, Instant serverTime, boolean resumed) {
    }

    public record AnswerDto(UUID answerId, @NotNull UUID questionId, @Size(max = 200) String answer) {
    }

    public record SubmitRequest(@NotNull @Size(max = 100) List<@Valid AnswerDto> answers) {
    }
}
