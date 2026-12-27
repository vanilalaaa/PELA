package com.pela.roadmap.application.usecase;

import com.pela.gamification.application.port.in.LearnerStatsUseCase;
import com.pela.gamification.application.port.in.RecordSessionCompletedUseCase;
import com.pela.gamification.domain.SessionSource;
import com.pela.roadmap.application.port.in.LessonUseCase;
import com.pela.roadmap.application.port.out.LessonSessionPort;
import com.pela.roadmap.application.port.out.LessonSessionPort.LoggedAnswer;
import com.pela.roadmap.application.port.out.LessonSessionPort.StoredSession;
import com.pela.roadmap.application.port.out.RoadmapReadPort;
import com.pela.roadmap.application.port.out.RoadmapReadPort.LevelContent;
import com.pela.roadmap.application.port.out.VocabularyPort;
import com.pela.roadmap.domain.LessonContent;
import com.pela.roadmap.domain.LessonGrading;
import com.pela.roadmap.domain.LessonWord;
import com.pela.roadmap.domain.RoadmapPolicy;
import com.pela.roadmap.domain.RoadmapPolicy.LessonView;
import com.pela.roadmap.domain.RoadmapPolicy.TopicView;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.domain.assessment.AssessmentQuestion;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.srs.application.port.in.RecordLessonErrorsUseCase;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class LessonService implements LessonUseCase {

    static final String MAX_INCORRECT = "lesson.max_incorrect_attempts";
    static final String REVIEW_ITEMS = "lesson.review_items_from_previous";
    static final String RESUME_MAX_BYTES = "lesson.resume_state_max_bytes";
    static final String STAR_BANDS = "star.bands";
    static final String OFFLINE_MAX_AGE_DAYS = "sync.offline_max_age_days";

    private final RoadmapService roadmap;
    private final RoadmapReadPort read;
    private final VocabularyPort vocabulary;
    private final LessonSessionPort sessions;
    private final RecordLessonErrorsUseCase lessonErrors;
    private final RecordSessionCompletedUseCase gamification;
    private final LearnerStatsUseCase stats;
    private final SettingsPort settings;
    private final ClockPort clock;
    private final TransactionPort tx;

    public LessonService(RoadmapService roadmap, RoadmapReadPort read, VocabularyPort vocabulary,
            LessonSessionPort sessions, RecordLessonErrorsUseCase lessonErrors,
            RecordSessionCompletedUseCase gamification, LearnerStatsUseCase stats, SettingsPort settings,
            ClockPort clock, TransactionPort tx) {
        this.roadmap = roadmap;
        this.read = read;
        this.vocabulary = vocabulary;
        this.sessions = sessions;
        this.lessonErrors = lessonErrors;
        this.gamification = gamification;
        this.stats = stats;
        this.settings = settings;
        this.clock = clock;
        this.tx = tx;
    }

    @Override
    public LessonDetail lesson(UUID userId, UUID lessonId) {
        Located located = locate(userId, lessonId);
        return new LessonDetail(lessonId, located.topic().topicId(), located.topic().name(),
                located.topic().orderIndex(), located.lesson().orderIndex(), located.topic().lessons().size(),
                located.lesson().status(), located.lesson().starsEarned(), settings.requiredInt(MAX_INCORRECT),
                starBands().stream().map(b -> new StarBand(b[0], (int) b[1])).toList(), content(located));
    }

    @Override
    public void saveProgress(UUID userId, UUID lessonId, String resumeStateJson) {
        if (resumeStateJson == null
                || resumeStateJson.getBytes(StandardCharsets.UTF_8).length > settings.requiredInt(RESUME_MAX_BYTES)) {
            throw new ValidationFailedException("VALIDATION_FAILED", "resumeState is missing or too large",
                    List.of(Map.of("field", "resumeState", "message", "is missing or too large")));
        }
        Located located = requireOpen(locate(userId, lessonId));
        tx.inTransaction(() -> {
            sessions.saveResumeState(userId, lessonId, resumeStateJson);
            sessions.markTopicStarted(userId, located.topic().topicId());
            return null;
        });
    }

    @Override
    public CompletedLesson complete(UUID userId, UUID lessonId, CompleteCommand command) {
        var existing = sessions.find(userId, command.sessionId());
        if (existing.isPresent()) {
            return duplicate(existing.get(), lessonId);
        }
        Located located = requireOpen(locate(userId, lessonId));
        Instant now = clock.now();
        Instant completedAt = command.completedAt() == null || command.completedAt().isAfter(now) ? now
                : command.completedAt();
        // K36: giờ thiết bị chỉnh được, nên không nhận bài quá cũ để không dựng lại được streak
        if (completedAt.isBefore(now.minus(Duration.ofDays(settings.requiredInt(OFFLINE_MAX_AGE_DAYS))))) {
            throw new ValidationFailedException("OFFLINE_SESSION_EXPIRED", "Session was completed too long ago", null);
        }
        Instant startedAt = command.startedAt() == null || command.startedAt().isAfter(completedAt) ? completedAt
                : command.startedAt();

        List<AssessmentQuestion> questions = LessonContent.questions(content(located));
        var result = LessonGrading.grade(questions, command.answers(), settings.requiredInt(MAX_INCORRECT));
        // Bài chỉ hoàn thành khi mọi câu đã qua (BR-21); thiếu câu thì không được mở bài sau, cộng sao hay streak
        if (result.unresolved() > 0) {
            throw new ValidationFailedException("LESSON_INCOMPLETE", "Every question must be passed before completing",
                    Map.of("total", result.total(), "unresolved", result.unresolved()));
        }
        int stars = LessonGrading.stars(result.correctFirstTry(), result.total(), starBands());

        return tx.inTransaction(() -> {
            sessions.lockLesson(userId, lessonId);
            int previousBest = sessions.bestStars(userId, lessonId);
            int added = Math.max(0, stars - previousBest);
            StoredSession session = new StoredSession(command.sessionId(), userId, lessonId, result.correctFirstTry(),
                    result.total(), stars, previousBest, added, result.errorVocabIds().size(), completedAt);
            if (!sessions.insert(session, startedAt, result.wrongItems(), result.errorVocabIds())) {
                return duplicate(sessions.find(userId, command.sessionId()).orElseThrow(() -> new ConflictException(
                        "SESSION_ID_CONFLICT", "sessionId is already used", null)), lessonId);
            }
            sessions.logAnswers(userId, lessonId, result.graded().stream()
                    .map(g -> new LoggedAnswer(answerId(command.sessionId(), g.attempt()), g.question().vocabId(),
                            g.question().type(), Map.of("questionId", g.question().questionId().toString(),
                                    "prompt", g.question().prompt(), "options", g.question().options()),
                            g.attempt().answer(), g.attempt().attemptNo(), g.correct(), completedAt))
                    .toList());
            lessonErrors.incrementErrorCounts(userId, result.errorVocabIds());
            sessions.markLessonCompleted(userId, lessonId, stars, result.correctFirstTry(), result.total(), completedAt);
            sessions.markTopicStarted(userId, located.topic().topicId());
            var recorded = gamification.record(new RecordSessionCompletedUseCase.Command(userId, SessionSource.LESSON,
                    command.sessionId(), stars, added, completedAt, lessonId, command.countStreak()));
            return new CompletedLesson(command.sessionId(), lessonId, result.correctFirstTry(), result.total(), stars,
                    previousBest, added, result.errorVocabIds().size(), recorded.currentStreak(),
                    recorded.newBadgeIds(), recorded.unlockedTopicIds(), false);
        });
    }

    @Override
    public LessonReview review(UUID userId, UUID lessonId) {
        locate(userId, lessonId);
        var latest = sessions.latestWrongItems(userId, lessonId)
                .orElseThrow(() -> new NotFoundException("LESSON_NOT_COMPLETED", "No completed session for this lesson", null));
        return new LessonReview(latest.sessionId(), latest.completedAt(), latest.items());
    }

    private CompletedLesson duplicate(StoredSession s, UUID lessonId) {
        if (!s.lessonId().equals(lessonId)) {
            throw new ConflictException("SESSION_ID_CONFLICT", "sessionId belongs to another lesson", null);
        }
        return new CompletedLesson(s.sessionId(), s.lessonId(), s.correctCount(), s.totalCount(), s.stars(),
                s.previousBest(), s.starsAdded(), s.errorWordCount(), stats.stats(s.userId()).currentStreak(), List.of(),
                List.of(), true);
    }

    /** Id bản ghi answer_log suy từ (phiên, câu, lần thử) để gửi lại không tạo trùng. */
    static UUID answerId(UUID sessionId, LessonGrading.Attempt a) {
        return UUID.nameUUIDFromBytes((sessionId + ":" + a.questionId() + ":" + a.attemptNo())
                .getBytes(StandardCharsets.UTF_8));
    }

    private List<LessonContent.Item> content(Located located) {
        UUID lessonId = located.lesson().lessonId();
        UUID previousId = previousLesson(located).map(LessonView::lessonId).orElse(null);
        Map<UUID, List<LessonWord>> words = vocabulary.lessonWords(
                previousId == null ? List.of(lessonId) : List.of(lessonId, previousId));
        List<LessonWord> previous = previousId == null ? List.of()
                : words.getOrDefault(previousId, List.of()).stream().filter(LessonWord::isNewWord).toList();
        return LessonContent.build(lessonId, words.getOrDefault(lessonId, List.of()), previous,
                settings.requiredInt(REVIEW_ITEMS), vocabulary.topicVocabulary(located.topic().topicId()));
    }

    private java.util.Optional<LessonView> previousLesson(Located located) {
        LessonView prev = null;
        for (LessonView l : located.topic().lessons()) {
            if (l.lessonId().equals(located.lesson().lessonId())) {
                return java.util.Optional.ofNullable(prev);
            }
            prev = l;
        }
        return java.util.Optional.empty();
    }

    private List<double[]> starBands() {
        List<?> raw = settings.requiredJson(STAR_BANDS, List.class);
        return raw.stream().map(o -> (Map<?, ?>) o)
                .map(m -> new double[] {((Number) m.get("min_pct")).doubleValue(), ((Number) m.get("stars")).doubleValue()})
                .toList();
    }

    record Located(TopicView topic, LessonView lesson) {
    }

    private Located locate(UUID userId, UUID lessonId) {
        LevelContent level = read.levelOfLesson(userId, lessonId).orElseThrow(LessonService::lessonNotFound);
        for (TopicView topic : roadmap.build(level, roadmap.currentLevel(userId))) {
            for (LessonView lesson : topic.lessons()) {
                if (lesson.lessonId().equals(lessonId)) {
                    return new Located(topic, lesson);
                }
            }
        }
        throw lessonNotFound();
    }

    private static NotFoundException lessonNotFound() {
        return new NotFoundException("LESSON_NOT_FOUND", "Lesson not found", null);
    }

    private static Located requireOpen(Located located) {
        if (RoadmapPolicy.LOCKED.equals(located.lesson().status())) {
            throw new ConflictException("LESSON_LOCKED", "Lesson is not unlocked yet", null);
        }
        return located;
    }
}
