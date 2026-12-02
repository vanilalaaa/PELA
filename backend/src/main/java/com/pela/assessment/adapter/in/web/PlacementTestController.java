package com.pela.assessment.adapter.in.web;

import com.pela.assessment.adapter.in.web.AssessmentDtos.QuestionDto;
import com.pela.assessment.adapter.in.web.AssessmentDtos.SubmitRequest;
import com.pela.assessment.application.port.in.PlacementTestUseCase;
import com.pela.assessment.application.port.in.PlacementTestUseCase.PlacementResult;
import com.pela.shared.adapter.in.web.CurrentUserId;
import com.pela.shared.application.port.out.ClockPort;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** UC-03: bài xếp lớp (chỉ online, Placement.Test.Online). */
@RestController
@RequestMapping("/v1/placement-test")
public class PlacementTestController {

    private final PlacementTestUseCase placement;
    private final ClockPort clock;

    public PlacementTestController(PlacementTestUseCase placement, ClockPort clock) {
        this.placement = placement;
        this.clock = clock;
    }

    @PostMapping("/start")
    public StartResponse start(@CurrentUserId UUID userId) {
        var s = placement.start(userId);
        return new StartResponse(s.attemptId(), s.orientedLevel().name(), s.testedLevel().name(),
                QuestionDto.of(s.questions()), s.deadlineAt(), clock.now(), s.resumed());
    }

    @PostMapping("/{attemptId}/submit")
    public ResultResponse submit(@CurrentUserId UUID userId, @PathVariable UUID attemptId,
            @Valid @RequestBody SubmitRequest request) {
        return ResultResponse.of(placement.submit(userId, attemptId, request.answerMap(), request.answerIds()));
    }

    @GetMapping("/{attemptId}/result")
    public ResultResponse result(@CurrentUserId UUID userId, @PathVariable UUID attemptId) {
        return ResultResponse.of(placement.result(userId, attemptId));
    }

    @PostMapping("/start-from-beginning")
    public LevelResponse startFromBeginning(@CurrentUserId UUID userId) {
        return new LevelResponse(placement.startFromBeginning(userId).name(), "done");
    }

    public record StartResponse(UUID attemptId, String orientedLevel, String testedLevel, List<QuestionDto> questions,
            Instant deadlineAt, Instant serverTime, boolean resumed) {
    }

    public record ResultResponse(UUID attemptId, String status, String orientedLevel, String testedLevel, int score,
            int correctCount, int totalQuestions, boolean passed, String placedLevel, Instant attemptedAt,
            Instant submittedAt) {

        static ResultResponse of(PlacementResult r) {
            return new ResultResponse(r.attemptId(), r.status(), name(r.orientedLevel()), r.testedLevel().name(),
                    r.score(), r.correctCount(), r.totalQuestions(), r.passed(), name(r.placedLevel()), r.attemptedAt(),
                    r.submittedAt());
        }

        private static String name(Enum<?> e) {
            return e == null ? null : e.name();
        }
    }

    public record LevelResponse(String cefrLevel, String onboardingStatus) {
    }
}
