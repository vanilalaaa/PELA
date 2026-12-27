package com.pela.assessment.application.usecase;

import com.pela.assessment.application.port.in.LevelChangeUseCase;
import com.pela.assessment.application.port.out.AnswerLogPort;
import com.pela.assessment.application.port.out.LevelUpAttemptPort;
import com.pela.shared.domain.assessment.AssessmentGrade;
import com.pela.shared.domain.assessment.AssessmentQuestion;
import com.pela.shared.domain.assessment.AttemptStatus;
import com.pela.assessment.domain.LevelUpAttempt;
import com.pela.shared.domain.assessment.QuestionSelection;
import com.pela.identity.application.port.in.LearnerLevelUseCase;
import com.pela.roadmap.application.port.in.LevelProgressUseCase;
import com.pela.roadmap.application.port.in.VocabularyCatalogUseCase;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.domain.CefrLevel;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.ServiceUnavailableException;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.shared.domain.generator.VocabEntry;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class LevelChangeService implements LevelChangeUseCase {

    static final String QUESTION_COUNT = "level_up.question_count";
    static final String DURATION_MINUTES = "level_up.duration_minutes";
    static final String PASS_PERCENT = "level_up.pass_percent";
    static final String COOLDOWN_DAYS = "level_up.cooldown_days_after_fail";
    static final String CONTEXT = "level_up";

    private final LevelUpAttemptPort attempts;
    private final AnswerLogPort answerLog;
    private final LearnerLevelUseCase levels;
    private final LevelProgressUseCase levelProgress;
    private final VocabularyCatalogUseCase vocabulary;
    private final SettingsPort settings;
    private final ClockPort clock;
    private final IdGeneratorPort ids;
    private final TransactionPort tx;

    public LevelChangeService(LevelUpAttemptPort attempts, AnswerLogPort answerLog, LearnerLevelUseCase levels,
            LevelProgressUseCase levelProgress, VocabularyCatalogUseCase vocabulary, SettingsPort settings,
            ClockPort clock, IdGeneratorPort ids, TransactionPort tx) {
        this.attempts = attempts;
        this.answerLog = answerLog;
        this.levels = levels;
        this.levelProgress = levelProgress;
        this.vocabulary = vocabulary;
        this.settings = settings;
        this.clock = clock;
        this.ids = ids;
        this.tx = tx;
    }

    @Override
    public LevelOptions options(UUID userId) {
        CefrLevel current = currentLevel(userId);
        Instant now = clock.now();
        Optional<LevelUpAttempt> open = openAttempt(userId, now);
        Map<CefrLevel, String> statuses = levelProgress.statuses(userId);
        List<LevelOption> options = new ArrayList<>();
        for (CefrLevel l : CefrLevel.values()) {
            if (l != current) {
                options.add(new LevelOption(l, l.isAbove(current) ? "up" : "down", statuses.getOrDefault(l, "locked")));
            }
        }
        return new LevelOptions(current, options, config(), nextAttemptAt(userId, now).orElse(null),
                open.map(a -> new OpenAttempt(a.attemptId(), a.targetLevel(), a.deadlineAt())).orElse(null));
    }

    @Override
    public CefrLevel moveDown(UUID userId, CefrLevel target) {
        CefrLevel current = currentLevel(userId);
        if (!target.isBelow(current)) {
            throw invalidTarget("must be below the current level");
        }
        tx.inTransaction(() -> {
            levels.setLevel(userId, target);
            levelProgress.moveDownTo(userId, target);
            return null;
        });
        return target;
    }

    @Override
    public StartedLevelUp startLevelUp(UUID userId, CefrLevel target) {
        CefrLevel current = currentLevel(userId);
        Instant now = clock.now();
        Optional<LevelUpAttempt> open = openAttempt(userId, now);
        if (open.isPresent()) {
            return resumed(open.get(), target);
        }
        if (!target.isAbove(current)) {
            throw invalidTarget("must be above the current level");
        }
        Optional<Instant> next = nextAttemptAt(userId, now);
        if (next.isPresent()) {
            throw new ConflictException("COOLDOWN_ACTIVE", "A failed level-up test blocks new attempts for a while",
                    Map.of("nextAttemptAt", next.get().toString()));
        }
        int count = settings.requiredInt(QUESTION_COUNT);
        List<VocabEntry> pool = vocabulary.levelVocabulary(target.name());
        if (pool.size() < count) {
            throw new ServiceUnavailableException("LEVEL_UP_UNAVAILABLE",
                    "Not enough published content to build the level-up test", Map.of("targetLevel", target.name()));
        }
        UUID attemptId = ids.newId();
        List<AssessmentQuestion> questions = QuestionSelection.generate(QuestionSelection.seedOf(attemptId), pool, count);
        LevelUpAttempt attempt = new LevelUpAttempt(attemptId, userId, current, target, AttemptStatus.IN_PROGRESS,
                questions, now, now.plus(Duration.ofMinutes(settings.requiredInt(DURATION_MINUTES))), null, null, null);
        if (!attempts.insert(attempt)) {
            // Hai thiết bị bấm bắt đầu cùng lúc: trả lượt đã tạo. Lượt đó vừa đóng thì không có attemptId để trả,
            // nên dùng mã riêng thay cho LEVEL_UP_CONFLICT
            return resumed(attempts.findOpen(userId).orElseThrow(() -> new ConflictException("LEVEL_UP_RETRY",
                    "Level-up test was started elsewhere, please retry", null)), target);
        }
        return started(attempt, false);
    }

    private StartedLevelUp resumed(LevelUpAttempt a, CefrLevel target) {
        if (a.targetLevel() != target) {
            throw new ConflictException("LEVEL_UP_CONFLICT", "Another level-up test is in progress",
                    Map.of("attemptId", a.attemptId().toString(), "targetLevel", a.targetLevel().name()));
        }
        return started(a, true);
    }

    @Override
    public LevelUpResult submitLevelUp(UUID userId, UUID attemptId, Map<UUID, String> answers,
            Map<UUID, UUID> answerIds) {
        LevelUpAttempt attempt = attempts.find(userId, attemptId)
                .orElseThrow(() -> new NotFoundException("ATTEMPT_NOT_FOUND", "Level-up attempt not found", null));
        Instant now = clock.now();
        if (attempt.isFinished()) {
            return result(attempt, now);
        }
        // Nộp sau giờ làm bài (AS-12): vẫn chấm phần đã gửi nhưng ghi expired
        AttemptStatus status = now.isBefore(attempt.deadlineAt()) ? AttemptStatus.SUBMITTED : AttemptStatus.EXPIRED;
        return result(finish(attempt, answers, answerIds, status, now), now);
    }

    private LevelUpAttempt finish(LevelUpAttempt attempt, Map<UUID, String> answers, Map<UUID, UUID> answerIds,
            AttemptStatus status, Instant now) {
        AssessmentGrade grade = AssessmentGrade.of(attempt.questions(), answers);
        boolean passed = grade.reaches(settings.requiredDouble(PASS_PERCENT));
        boolean finished = tx.inTransaction(() -> {
            if (!attempts.finish(attempt.attemptId(), status, grade.scorePercent(), passed, now)) {
                return false;
            }
            answerLog.saveAll(attempt.userId(), CONTEXT, attempt.attemptId(),
                    PlacementTestService.logged(attempt.questions(), answers, answerIds, grade, now, ids));
            if (passed) {
                // BR-28: các cấp trung gian thành completed, không thêm từ vựng vào review pool
                levels.setLevel(attempt.userId(), attempt.targetLevel());
                levelProgress.placeAt(attempt.userId(), attempt.targetLevel());
            }
            return true;
        });
        return finished
                ? new LevelUpAttempt(attempt.attemptId(), attempt.userId(), attempt.fromLevel(), attempt.targetLevel(),
                        status, attempt.questions(), attempt.startedAt(), attempt.deadlineAt(), grade.scorePercent(),
                        passed, now)
                : attempts.find(attempt.userId(), attempt.attemptId()).orElseThrow();
    }

    /** Lượt đang làm còn hạn; lượt quá hạn bị đóng (chấm như chưa trả lời câu nào) trước khi trả về. */
    private Optional<LevelUpAttempt> openAttempt(UUID userId, Instant now) {
        Optional<LevelUpAttempt> open = attempts.findOpen(userId);
        if (open.isPresent() && !open.get().isOpenAt(now)) {
            finish(open.get(), Map.of(), Map.of(), AttemptStatus.EXPIRED, now);
            return Optional.empty();
        }
        return open;
    }

    private Optional<Instant> nextAttemptAt(UUID userId, Instant now) {
        int days = settings.requiredInt(COOLDOWN_DAYS);
        return attempts.latestFailed(userId)
                .map(a -> a.submittedAt().plus(Duration.ofDays(days)))
                .filter(now::isBefore);
    }

    private LevelUpResult result(LevelUpAttempt a, Instant now) {
        CefrLevel level = levels.currentLevel(a.userId()).orElse(a.fromLevel());
        Instant next = Boolean.TRUE.equals(a.passed()) ? null : nextAttemptAt(a.userId(), now).orElse(null);
        return new LevelUpResult(a.attemptId(), a.status().db(), a.fromLevel(), a.targetLevel(),
                a.score() == null ? 0 : a.score(), answerLog.countCorrect(a.userId(), CONTEXT, a.attemptId()),
                a.questions().size(), Boolean.TRUE.equals(a.passed()), level, next, a.submittedAt());
    }

    private TestConfig config() {
        return new TestConfig(settings.requiredInt(QUESTION_COUNT), settings.requiredInt(DURATION_MINUTES),
                settings.requiredDouble(PASS_PERCENT), settings.requiredInt(COOLDOWN_DAYS));
    }

    private CefrLevel currentLevel(UUID userId) {
        return levels.currentLevel(userId).orElseThrow(() -> new ConflictException("ONBOARDING_INCOMPLETE",
                "Learner has no CEFR level yet", null));
    }

    private static StartedLevelUp started(LevelUpAttempt a, boolean resumed) {
        return new StartedLevelUp(a.attemptId(), a.fromLevel(), a.targetLevel(), a.questions(), a.startedAt(),
                a.deadlineAt(), resumed);
    }

    private static ValidationFailedException invalidTarget(String message) {
        return new ValidationFailedException("INVALID_TARGET_LEVEL", "Target level is not allowed",
                List.of(Map.of("field", "targetLevel", "message", message)));
    }
}
