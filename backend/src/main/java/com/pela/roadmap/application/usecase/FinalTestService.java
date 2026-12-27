package com.pela.roadmap.application.usecase;

import com.pela.gamification.application.port.in.RecordAchievementUseCase;
import com.pela.identity.application.port.in.LearnerLevelUseCase;
import com.pela.notification.application.port.in.NotifyUseCase;
import com.pela.notification.domain.NotificationType;
import com.pela.roadmap.application.port.in.FinalTestUseCase;
import com.pela.roadmap.application.port.in.LevelProgressUseCase;
import com.pela.roadmap.application.port.out.FinalTestPort;
import com.pela.roadmap.application.port.out.FinalTestPort.LoggedAnswer;
import com.pela.roadmap.application.port.out.RoadmapReadPort;
import com.pela.roadmap.application.port.out.VocabularyPort;
import com.pela.roadmap.domain.FinalTestAttempt;
import com.pela.roadmap.domain.LessonWord;
import com.pela.roadmap.domain.RoadmapPolicy;
import com.pela.roadmap.domain.RoadmapPolicy.FinalTestView;
import com.pela.roadmap.domain.RoadmapPolicy.LessonView;
import com.pela.roadmap.domain.RoadmapPolicy.TopicView;
import com.pela.roadmap.domain.RoadmapTopic;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.domain.CefrLevel;
import com.pela.shared.domain.assessment.AssessmentGrade;
import com.pela.shared.domain.assessment.AssessmentQuestion;
import com.pela.shared.domain.assessment.AttemptStatus;
import com.pela.shared.domain.assessment.QuestionSelection;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.LockedException;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.ServiceUnavailableException;
import com.pela.shared.domain.generator.VocabEntry;
import com.pela.srs.application.port.in.GraduateTopicVocabularyUseCase;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class FinalTestService implements FinalTestUseCase {

    private static final Logger log = LoggerFactory.getLogger(FinalTestService.class);

    static final String PASS_PERCENT = "final_test.pass_percent";
    static final String ABANDON_MINUTES = "assessment.abandon_timeout_minutes";

    private final RoadmapService roadmap;
    private final RoadmapReadPort read;
    private final VocabularyPort vocabulary;
    private final FinalTestPort finalTests;
    private final GraduateTopicVocabularyUseCase graduation;
    private final RecordAchievementUseCase achievements;
    private final LearnerLevelUseCase levels;
    private final LevelProgressUseCase levelProgress;
    private final SettingsPort settings;
    private final ClockPort clock;
    private final IdGeneratorPort ids;
    private final TransactionPort tx;
    private final NotifyUseCase notify;

    public FinalTestService(RoadmapService roadmap, RoadmapReadPort read, VocabularyPort vocabulary,
            FinalTestPort finalTests, GraduateTopicVocabularyUseCase graduation, RecordAchievementUseCase achievements,
            LearnerLevelUseCase levels, LevelProgressUseCase levelProgress, SettingsPort settings, ClockPort clock,
            IdGeneratorPort ids, TransactionPort tx, NotifyUseCase notify) {
        this.notify = notify;
        this.roadmap = roadmap;
        this.read = read;
        this.vocabulary = vocabulary;
        this.finalTests = finalTests;
        this.graduation = graduation;
        this.achievements = achievements;
        this.levels = levels;
        this.levelProgress = levelProgress;
        this.settings = settings;
        this.clock = clock;
        this.ids = ids;
        this.tx = tx;
    }

    @Override
    public StartedFinalTest start(UUID userId, UUID topicId) {
        Instant now = clock.now();
        TopicView topic = roadmap.topic(userId, topicId);
        Optional<FinalTestAttempt> open = finalTests.findOpen(userId, topicId);
        if (open.isPresent()) {
            if (open.get().isOpenAt(now)) {
                FinalTestAttempt a = open.get();
                return new StartedFinalTest(a.attemptId(), topicId, a.unlockCycle(), a.attemptNumber(),
                        topic.finalTest().attemptsAllowed(), a.questions(), a.deadlineAt(), true);
            }
            // Bỏ dở quá hạn: chấm như chưa trả lời, lượt vẫn tính (BR-20)
            finish(open.get(), topic, Map.of(), Map.of(), AttemptStatus.EXPIRED, now);
            topic = roadmap.topic(userId, topicId);
        }
        FinalTestView ft = requireStartable(topic);
        List<VocabEntry> pool = vocabulary.topicVocabulary(topicId);
        int count = ft.questionCount();
        if (pool.size() < count) {
            throw new ServiceUnavailableException("FINAL_TEST_UNAVAILABLE",
                    "Topic does not have enough vocabulary for the final test", Map.of("required", count));
        }
        UUID attemptId = ids.newId();
        List<AssessmentQuestion> questions = QuestionSelection.generate(QuestionSelection.seedOf(attemptId), pool,
                count, com.pela.shared.domain.generator.GeneratorConfig.defaults());
        FinalTestAttempt attempt = new FinalTestAttempt(attemptId, userId, topicId, ft.unlockCycle(),
                ft.attemptsUsed() + 1, AttemptStatus.IN_PROGRESS, questions, now,
                now.plus(Duration.ofMinutes(settings.requiredInt(ABANDON_MINUTES))), null, null, null);
        boolean inserted = tx.inTransaction(() -> {
            if (!finalTests.insert(attempt)) {
                return false;
            }
            finalTests.openTopic(userId, topicId);
            return true;
        });
        if (!inserted) {
            // Hai thiết bị bấm bắt đầu cùng lúc: trả lượt đã tạo
            return start(userId, topicId);
        }
        return new StartedFinalTest(attemptId, topicId, ft.unlockCycle(), attempt.attemptNumber(), ft.attemptsAllowed(),
                questions, attempt.deadlineAt(), false);
    }

    @Override
    public FinalTestResult submit(UUID userId, UUID topicId, UUID attemptId, Map<UUID, String> answers,
            Map<UUID, UUID> answerIds) {
        FinalTestAttempt attempt = load(userId, topicId, attemptId);
        TopicView topic = roadmap.topic(userId, topicId);
        if (attempt.isFinished()) {
            return result(attempt, topic, null, 0, null);
        }
        Instant now = clock.now();
        AttemptStatus status = now.isBefore(attempt.deadlineAt()) ? AttemptStatus.SUBMITTED : AttemptStatus.EXPIRED;
        return finish(attempt, topic, answers, answerIds, status, now);
    }

    @Override
    public FinalTestResult result(UUID userId, UUID topicId, UUID attemptId) {
        FinalTestAttempt attempt = load(userId, topicId, attemptId);
        TopicView topic = roadmap.topic(userId, topicId);
        if (attempt.isFinished()) {
            return result(attempt, topic, null, 0, null);
        }
        Instant now = clock.now();
        if (attempt.isOpenAt(now)) {
            throw new ConflictException("ATTEMPT_IN_PROGRESS", "Final test has not been submitted yet", null);
        }
        return finish(attempt, topic, Map.of(), Map.of(), AttemptStatus.EXPIRED, now);
    }

    @Override
    public AttemptHistory attempts(UUID userId, UUID topicId) {
        TopicView topic = roadmap.topic(userId, topicId);
        FinalTestView ft = topic.finalTest();
        List<AttemptSummary> list = finalTests.list(userId, topicId).stream()
                .map(a -> new AttemptSummary(a.attemptId(), a.unlockCycle(), a.attemptNumber(), a.status().db(),
                        a.score(), a.passed(), a.attemptedAt(), a.submittedAt()))
                .toList();
        return new AttemptHistory(topicId, ft.status(), ft.lockReason(), ft.unlockCycle(), ft.attemptsUsed(),
                ft.attemptsAllowed(), remaining(ft), ft.starsEarnedSinceLock(), ft.starsRequiredToUnlock(),
                ft.passPercent(), list);
    }

    private FinalTestResult finish(FinalTestAttempt attempt, TopicView topic, Map<UUID, String> answers,
            Map<UUID, UUID> answerIds, AttemptStatus status, Instant now) {
        AssessmentGrade grade = AssessmentGrade.of(attempt.questions(), answers);
        boolean passed = grade.reaches(settings.requiredDouble(PASS_PERCENT));
        int allowed = RoadmapPolicy.attemptsAllowed(attempt.unlockCycle(), roadmap.finalTestConfig().maxAttemptsFirstCycle());
        UUID userId = attempt.userId();
        Outcome outcome = tx.inTransaction(() -> {
            if (!finalTests.finish(attempt.attemptId(), status, grade.scorePercent(), passed, now)) {
                return null;
            }
            // Ghi mọi câu, kể cả câu không trả lời (tính sai) để chấm lại và gợi ý Lesson
            finalTests.logAnswers(userId, attempt.attemptId(), attempt.questions().stream()
                    .map(q -> new LoggedAnswer(answerIds.getOrDefault(q.questionId(), ids.newId()), q.vocabId(),
                            q.type(), Map.of("questionId", q.questionId().toString(), "prompt", q.prompt(),
                                    "options", q.options()),
                            answers.get(q.questionId()), grade.correctByQuestion().get(q.questionId()), now))
                    .toList());
            if (passed) {
                return pass(userId, topic, attempt.attemptId(), now);
            }
            if (attempt.attemptNumber() >= allowed) {
                finalTests.lockTopic(userId, topic.topicId(), now);
            }
            return new Outcome(null, 0, null);
        });
        FinalTestAttempt stored = finalTests.find(userId, topic.topicId(), attempt.attemptId()).orElseThrow();
        TopicView after = roadmap.topic(userId, topic.topicId());
        return outcome == null ? result(stored, after, null, 0, null)
                : result(stored, after, outcome.unlocked(), outcome.wordsAdded(), outcome.newLevel());
    }

    record Outcome(UnlockedTopic unlocked, int wordsAdded, CefrLevel newLevel) {
    }

    /** FinalTest.Take.Pass: Topic hoàn thành, từ vào review pool (BR-6, BR-20), mở Topic kế hoặc lên cấp kế. */
    private Outcome pass(UUID userId, TopicView topic, UUID attemptId, Instant now) {
        finalTests.completeTopic(userId, topic.topicId(), now);
        int added = graduation.graduate(userId, topic.topicId()).added();
        achievements.finalTestPassed(userId, attemptId, now);
        List<RoadmapTopic> topics = read.publishedTopics(topic.level());
        Optional<RoadmapTopic> next = topics.stream().filter(t -> t.orderIndex() > topic.orderIndex())
                .min(Comparator.comparingInt(RoadmapTopic::orderIndex));
        if (next.isPresent()) {
            finalTests.openTopic(userId, next.get().topicId());
            return new Outcome(new UnlockedTopic(next.get().topicId(), next.get().name(), next.get().orderIndex()),
                    added, null);
        }
        // K6 (Roadmap.Structure.Sequence, ADR 0008): chỉ lên cấp khi MỌI Topic đã phát hành của cấp đều completed
        CefrLevel current = levels.currentLevel(userId).orElse(null);
        if (current != topic.level() || finalTests.countUnfinishedPublishedTopics(userId, current) > 0) {
            return new Outcome(null, added, null);
        }
        CefrLevel nextLevel = current.ordinal() < CefrLevel.values().length - 1
                ? CefrLevel.values()[current.ordinal() + 1] : null;
        if (nextLevel != null) {
            levels.setLevel(userId, nextLevel);
            levelProgress.placeAt(userId, nextLevel);
        } else {
            levelProgress.complete(userId, current);
        }
        Map<String, Object> payload = new HashMap<>();
        payload.put("level", current.name());
        payload.put("nextLevel", nextLevel == null ? null : nextLevel.name());
        // Đang trong transaction chấm bài: chỉ báo khi đã ghi xong
        tx.afterCommit(() -> notifyLevelCompleted(userId, current, payload));
        return new Outcome(null, added, nextLevel);
    }

    private void notifyLevelCompleted(UUID userId, CefrLevel level, Map<String, Object> payload) {
        try {
            notify.notify(userId, NotificationType.LEVEL_COMPLETED, payload, "level_completed:" + level.name());
        } catch (RuntimeException ex) {
            // Kết quả đã ghi; thông báo lỗi không làm hỏng phản hồi
            log.warn("level_completed notification failed: {}", ex.getClass().getSimpleName());
        }
    }

    private FinalTestResult result(FinalTestAttempt a, TopicView topic, UnlockedTopic unlocked, int wordsAdded,
            CefrLevel newLevel) {
        return new FinalTestResult(a.attemptId(), a.topicId(), a.status().db(), a.unlockCycle(), a.attemptNumber(),
                a.score() == null ? 0 : a.score(), finalTests.countCorrect(a.userId(), a.attemptId()),
                a.questions().size(), Boolean.TRUE.equals(a.passed()), topic.status(), remaining(topic.finalTest()),
                Boolean.TRUE.equals(a.passed()) ? List.of() : recommended(a, topic), unlocked, wordsAdded, newLevel,
                a.submittedAt());
    }

    /** FinalTest.Take.Progress: Lesson có nhiều từ sai nhất trước. */
    private List<RecommendedLesson> recommended(FinalTestAttempt a, TopicView topic) {
        Map<UUID, Integer> missedByVocab = new HashMap<>();
        finalTests.missedVocab(a.userId(), a.attemptId()).forEach(v -> missedByVocab.merge(v, 1, Integer::sum));
        List<RecommendedLesson> result = new ArrayList<>();
        Map<UUID, List<LessonWord>> words = vocabulary.lessonWords(
                topic.lessons().stream().map(LessonView::lessonId).toList());
        for (LessonView l : topic.lessons()) {
            int missed = 0;
            for (LessonWord w : words.getOrDefault(l.lessonId(), List.of())) {
                missed += missedByVocab.getOrDefault(w.vocabId(), 0);
            }
            if (missed > 0) {
                result.add(new RecommendedLesson(l.lessonId(), l.orderIndex(), missed));
            }
        }
        result.sort(Comparator.comparingInt(RecommendedLesson::missedCount).reversed()
                .thenComparingInt(RecommendedLesson::orderIndex));
        return result;
    }

    private static int remaining(FinalTestView ft) {
        if (!RoadmapPolicy.AVAILABLE.equals(ft.status())) {
            return 0;
        }
        return Math.max(0, ft.attemptsAllowed() - ft.attemptsUsed());
    }

    private static FinalTestView requireStartable(TopicView topic) {
        FinalTestView ft = topic.finalTest();
        if ("passed".equals(ft.status())) {
            throw new ConflictException("FINAL_TEST_PASSED", "Final test already passed", null);
        }
        if (RoadmapPolicy.LOCKED.equals(ft.status())) {
            if ("final_test_failed".equals(ft.lockReason())) {
                throw new LockedException("FINAL_TEST_LOCKED", "Final test is locked until more stars are earned",
                        Map.of("starsEarnedSinceLock", ft.starsEarnedSinceLock(),
                                "starsRequiredToUnlock", ft.starsRequiredToUnlock()));
            }
            if ("lessons_incomplete".equals(ft.lockReason())) {
                throw new ConflictException("LESSONS_INCOMPLETE", "Complete every lesson of the topic first", null);
            }
            throw new ConflictException("TOPIC_LOCKED", "Topic is not unlocked yet", null);
        }
        if (ft.attemptsUsed() >= ft.attemptsAllowed()) {
            throw new LockedException("FINAL_TEST_LOCKED", "No attempts left in this cycle",
                    Map.of("starsEarnedSinceLock", ft.starsEarnedSinceLock(),
                            "starsRequiredToUnlock", ft.starsRequiredToUnlock()));
        }
        return ft;
    }

    private FinalTestAttempt load(UUID userId, UUID topicId, UUID attemptId) {
        return finalTests.find(userId, topicId, attemptId)
                .orElseThrow(() -> new NotFoundException("ATTEMPT_NOT_FOUND", "Final test attempt not found", null));
    }
}
