package com.pela.assessment.adapter.in.web;

import com.pela.assessment.adapter.in.web.AssessmentDtos.QuestionDto;
import com.pela.assessment.adapter.in.web.AssessmentDtos.SubmitRequest;
import com.pela.assessment.application.port.in.LevelChangeUseCase;
import com.pela.assessment.application.port.in.LevelChangeUseCase.LevelUpResult;
import com.pela.assessment.application.port.in.LevelChangeUseCase.TestConfig;
import com.pela.shared.adapter.in.web.CurrentUserId;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.domain.CefrLevel;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** UC-25: đổi cấp độ (BR-28, AS-12). */
@RestController
public class LevelChangeController {

    private final LevelChangeUseCase levelChange;
    private final ClockPort clock;

    public LevelChangeController(LevelChangeUseCase levelChange, ClockPort clock) {
        this.levelChange = levelChange;
        this.clock = clock;
    }

    @GetMapping("/v1/level-change/options")
    public OptionsResponse options(@CurrentUserId UUID userId) {
        var o = levelChange.options(userId);
        return new OptionsResponse(o.currentLevel().name(),
                o.levels().stream().map(l -> new LevelDto(l.level().name(), l.direction(), l.status())).toList(),
                o.testConfig(), o.nextAttemptAt(),
                o.inProgress() == null ? null : new OpenAttemptDto(o.inProgress().attemptId(),
                        o.inProgress().targetLevel().name(), o.inProgress().deadlineAt()),
                clock.now());
    }

    @PostMapping("/v1/level-change/down")
    public LevelResponse down(@CurrentUserId UUID userId, @Valid @RequestBody TargetRequest request) {
        return new LevelResponse(levelChange.moveDown(userId, request.targetLevel()).name());
    }

    @PostMapping("/v1/level-up-tests")
    public StartResponse start(@CurrentUserId UUID userId, @Valid @RequestBody TargetRequest request) {
        var s = levelChange.startLevelUp(userId, request.targetLevel());
        return new StartResponse(s.attemptId(), s.fromLevel().name(), s.targetLevel().name(),
                QuestionDto.of(s.questions()), s.startedAt(), s.deadlineAt(), clock.now(), s.resumed());
    }

    @PostMapping("/v1/level-up-tests/{attemptId}/submit")
    public ResultResponse submit(@CurrentUserId UUID userId, @PathVariable UUID attemptId,
            @Valid @RequestBody SubmitRequest request) {
        return ResultResponse.of(levelChange.submitLevelUp(userId, attemptId, request.answerMap(), request.answerIds()));
    }

    public record TargetRequest(@NotNull CefrLevel targetLevel) {
    }

    public record LevelDto(String level, String direction, String status) {
    }

    public record OpenAttemptDto(UUID attemptId, String targetLevel, Instant deadlineAt) {
    }

    public record OptionsResponse(String currentLevel, List<LevelDto> levels, TestConfig testConfig,
            Instant nextAttemptAt, OpenAttemptDto inProgress, Instant serverTime) {
    }

    public record LevelResponse(String cefrLevel) {
    }

    public record StartResponse(UUID attemptId, String fromLevel, String targetLevel, List<QuestionDto> questions,
            Instant startedAt, Instant deadlineAt, Instant serverTime, boolean resumed) {
    }

    public record ResultResponse(UUID attemptId, String status, String fromLevel, String targetLevel, int score,
            int correctCount, int totalQuestions, boolean passed, String cefrLevel, Instant nextAttemptAt,
            Instant submittedAt) {

        static ResultResponse of(LevelUpResult r) {
            return new ResultResponse(r.attemptId(), r.status(), r.fromLevel().name(), r.targetLevel().name(),
                    r.score(), r.correctCount(), r.totalQuestions(), r.passed(), r.cefrLevel().name(),
                    r.nextAttemptAt(), r.submittedAt());
        }
    }
}
