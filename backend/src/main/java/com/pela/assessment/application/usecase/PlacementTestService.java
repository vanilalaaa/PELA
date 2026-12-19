package com.pela.assessment.application.usecase;

import com.pela.assessment.application.port.in.PlacementTestUseCase;
import com.pela.assessment.application.port.out.AnswerLogPort;
import com.pela.assessment.application.port.out.AnswerLogPort.LoggedAnswer;
import com.pela.assessment.application.port.out.PlacementAttemptPort;
import com.pela.shared.domain.assessment.AssessmentGrade;
import com.pela.shared.domain.assessment.AssessmentQuestion;
import com.pela.shared.domain.assessment.AttemptStatus;
import com.pela.assessment.domain.PlacementAttempt;
import com.pela.assessment.domain.PlacementFallbackPolicy;
import com.pela.assessment.domain.PlacementFallbackPolicy.Tier;
import com.pela.shared.domain.assessment.QuestionSelection;
import com.pela.identity.application.port.in.LearnerLevelUseCase;
import com.pela.onboarding.application.port.in.OnboardingStatusUseCase;
import com.pela.onboarding.application.port.in.OnboardingStatusUseCase.Status;
import com.pela.onboarding.application.port.in.OnboardingStatusUseCase.Step;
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
import com.pela.shared.domain.generator.VocabEntry;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class PlacementTestService implements PlacementTestUseCase {

    static final String PASS_PERCENT = "placement.pass_percent";
    static final String COUNT_MIN = "placement.question_count_min";
    static final String COUNT_MAX = "placement.question_count_max";
    static final String TIERS = "placement.fallback_tiers";
    static final String ABANDON_MINUTES = "assessment.abandon_timeout_minutes";

    private final PlacementAttemptPort attempts;
    private final AnswerLogPort answerLog;
    private final OnboardingStatusUseCase onboarding;
    private final LearnerLevelUseCase levels;
    private final LevelProgressUseCase levelProgress;
    private final VocabularyCatalogUseCase vocabulary;
    private final SettingsPort settings;
    private final ClockPort clock;
    private final IdGeneratorPort ids;
    private final TransactionPort tx;

    public PlacementTestService(PlacementAttemptPort attempts, AnswerLogPort answerLog,
            OnboardingStatusUseCase onboarding, LearnerLevelUseCase levels, LevelProgressUseCase levelProgress,
            VocabularyCatalogUseCase vocabulary, SettingsPort settings, ClockPort clock, IdGeneratorPort ids,
            TransactionPort tx) {
        this.attempts = attempts;
        this.answerLog = answerLog;
        this.onboarding = onboarding;
        this.levels = levels;
        this.levelProgress = levelProgress;
        this.vocabulary = vocabulary;
        this.settings = settings;
        this.clock = clock;
        this.ids = ids;
        this.tx = tx;
    }

    @Override
    public StartedPlacement start(UUID userId) {
        Instant now = clock.now();
        var existing = attempts.findByUser(userId);
        if (existing.isPresent()) {
            return resumeOrReject(existing.get(), now);
        }
        Status status = onboarding.status(userId);
        requirePlacementPending(status);
        CefrLevel oriented = status.orientedLevel();
        CefrLevel tested = oriented.previous().orElseThrow(() -> notRequired());

        List<VocabEntry> pool = vocabulary.levelVocabulary(tested.name());
        int count = Math.min(settings.requiredInt(COUNT_MAX), pool.size());
        if (count < settings.requiredInt(COUNT_MIN)) {
            throw new ServiceUnavailableException("PLACEMENT_UNAVAILABLE",
                    "Not enough published content to build the placement test", Map.of("testedLevel", tested.name()));
        }
        UUID attemptId = ids.newId();
        List<AssessmentQuestion> questions = QuestionSelection.generate(QuestionSelection.seedOf(attemptId), pool, count);
        Instant deadline = now.plus(Duration.ofMinutes(settings.requiredInt(ABANDON_MINUTES)));
        PlacementAttempt attempt = new PlacementAttempt(attemptId, userId, oriented, tested, AttemptStatus.IN_PROGRESS,
                questions, now, deadline, null, null, null, null);
        if (!attempts.insert(attempt)) {
            // Hai thiết bị bấm bắt đầu cùng lúc: dùng lượt đã được tạo
            return resumeOrReject(attempts.findByUser(userId).orElseThrow(), now);
        }
        return new StartedPlacement(attemptId, oriented, tested, questions, deadline, false);
    }

    @Override
    public PlacementResult submit(UUID userId, UUID attemptId, Map<UUID, String> answers, Map<UUID, UUID> answerIds) {
        PlacementAttempt attempt = load(userId, attemptId);
        if (attempt.isFinished()) {
            return result(attempt);
        }
        Instant now = clock.now();
        AttemptStatus finalStatus = now.isBefore(attempt.deadlineAt()) ? AttemptStatus.SUBMITTED : AttemptStatus.EXPIRED;
        return finish(attempt, answers, answerIds, finalStatus, now);
    }

    @Override
    public PlacementResult result(UUID userId, UUID attemptId) {
        PlacementAttempt attempt = load(userId, attemptId);
        if (attempt.isFinished()) {
            return result(attempt);
        }
        Instant now = clock.now();
        if (attempt.isOpenAt(now)) {
            throw new ConflictException("ATTEMPT_IN_PROGRESS", "Placement test has not been submitted yet", null);
        }
        return finish(attempt, Map.of(), Map.of(), AttemptStatus.EXPIRED, now);
    }

    @Override
    public CefrLevel startFromBeginning(UUID userId) {
        if (attempts.findByUser(userId).isPresent()) {
            throw alreadyTaken();
        }
        requirePlacementPending(onboarding.status(userId));
        tx.inTransaction(() -> {
            levels.setLevel(userId, CefrLevel.A1);
            levelProgress.placeAt(userId, CefrLevel.A1);
            return null;
        });
        return CefrLevel.A1;
    }

    private StartedPlacement resumeOrReject(PlacementAttempt attempt, Instant now) {
        if (attempt.isOpenAt(now)) {
            return new StartedPlacement(attempt.attemptId(), attempt.orientedLevel(), attempt.testedLevel(),
                    attempt.questions(), attempt.deadlineAt(), true);
        }
        if (!attempt.isFinished()) {
            // Bỏ dở quá hạn: chấm phần đã trả lời (không có), vẫn xếp cấp theo bảng BR-19
            finish(attempt, Map.of(), Map.of(), AttemptStatus.EXPIRED, now);
        }
        throw alreadyTaken();
    }

    private PlacementResult finish(PlacementAttempt attempt, Map<UUID, String> answers, Map<UUID, UUID> answerIds,
            AttemptStatus status, Instant now) {
        AssessmentGrade grade = AssessmentGrade.of(attempt.questions(), answers);
        var placement = PlacementFallbackPolicy.place(attempt.orientedLevel(), grade,
                settings.requiredDouble(PASS_PERCENT), tiers());
        boolean finished = tx.inTransaction(() -> {
            if (!attempts.finish(attempt.attemptId(), status, grade.scorePercent(), placement.passed(),
                    placement.level(), now)) {
                return false;
            }
            answerLog.saveAll(attempt.userId(), "placement", attempt.attemptId(),
                    logged(attempt.questions(), answers, answerIds, grade, now, ids));
            levels.setLevel(attempt.userId(), placement.level());
            levelProgress.placeAt(attempt.userId(), placement.level());
            return true;
        });
        // Gửi trùng đồng thời: trả kết quả của lần chấm đã ghi
        return result(finished
                ? new PlacementAttempt(attempt.attemptId(), attempt.userId(), attempt.orientedLevel(),
                        attempt.testedLevel(), status, attempt.questions(), attempt.attemptedAt(),
                        attempt.deadlineAt(), grade.scorePercent(), placement.passed(), placement.level(), now)
                : attempts.findByUser(attempt.userId()).orElseThrow());
    }

    /** Đáp án không kèm answerId (client cũ) thì server cấp id; gửi lại cùng answerId được bỏ qua. */
    static List<LoggedAnswer> logged(List<AssessmentQuestion> questions, Map<UUID, String> answers,
            Map<UUID, UUID> answerIds, AssessmentGrade grade, Instant at, IdGeneratorPort ids) {
        return questions.stream()
                .filter(q -> answers.containsKey(q.questionId()))
                .map(q -> new LoggedAnswer(answerIds.getOrDefault(q.questionId(), ids.newId()), q.vocabId(), q.type(),
                        Map.of("questionId", q.questionId().toString(), "prompt", q.prompt(), "options", q.options()),
                        answers.get(q.questionId()), grade.correctByQuestion().get(q.questionId()), at))
                .toList();
    }

    private PlacementResult result(PlacementAttempt a) {
        int correct = answerLog.countCorrect(a.userId(), "placement", a.attemptId());
        return new PlacementResult(a.attemptId(), a.status().db(), a.orientedLevel(), a.testedLevel(),
                a.score() == null ? 0 : a.score(), correct, a.questions().size(),
                Boolean.TRUE.equals(a.passed()), a.placedLevel(), a.attemptedAt(), a.submittedAt());
    }

    private Map<String, List<Tier>> tiers() {
        return TierJson.parse(settings.requiredJson(TIERS, Map.class));
    }

    private PlacementAttempt load(UUID userId, UUID attemptId) {
        return attempts.findByUser(userId)
                .filter(a -> a.attemptId().equals(attemptId))
                .orElseThrow(() -> new NotFoundException("ATTEMPT_NOT_FOUND", "Placement attempt not found", null));
    }

    private static void requirePlacementPending(Status status) {
        if (status.step() == Step.SURVEY_PENDING) {
            throw new ConflictException("SURVEY_REQUIRED", "Complete the onboarding survey first", null);
        }
        if (status.step() == Step.DONE) {
            throw notRequired();
        }
    }

    private static ConflictException notRequired() {
        return new ConflictException("PLACEMENT_NOT_REQUIRED", "Learner already has a CEFR level", null);
    }

    private static ConflictException alreadyTaken() {
        return new ConflictException("PLACEMENT_ALREADY_TAKEN", "The placement test can be taken only once", null);
    }

    /** Đọc system_setting placement.fallback_tiers. */
    static final class TierJson {
        private TierJson() {
        }

        @SuppressWarnings("unchecked")
        static Map<String, List<Tier>> parse(Map<?, ?> raw) {
            Map<String, List<Tier>> result = new java.util.HashMap<>();
            raw.forEach((level, list) -> result.put(level.toString(), ((List<Map<String, Object>>) list).stream()
                    .map(t -> new Tier(((Number) t.get("minPercent")).doubleValue(), t.get("level").toString()))
                    .toList()));
            return result;
        }
    }
}
