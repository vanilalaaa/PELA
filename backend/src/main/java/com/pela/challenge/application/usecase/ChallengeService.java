package com.pela.challenge.application.usecase;

import com.pela.challenge.application.port.in.ChallengeUseCase;
import com.pela.challenge.application.port.out.ChallengeStorePort;
import com.pela.challenge.domain.ChallengeItem;
import com.pela.challenge.domain.ChallengePolicy;
import com.pela.challenge.domain.ChallengeSession;
import com.pela.challenge.domain.ChallengeType;
import com.pela.gamification.application.port.in.RecordSessionCompletedUseCase;
import com.pela.gamification.domain.SessionSource;
import com.pela.identity.application.port.in.LearnerLevelUseCase;
import com.pela.onboarding.application.port.in.LearnerPreferencesUseCase;
import com.pela.roadmap.application.port.in.VocabularyCatalogUseCase;
import com.pela.roadmap.application.port.in.VocabularyCatalogUseCase.WordDetail;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.domain.CefrLevel;
import com.pela.shared.domain.assessment.AssessmentQuestion;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.shared.domain.generator.ChallengeComposer;
import com.pela.shared.domain.generator.ChallengeComposer.DueVocab;
import com.pela.shared.domain.generator.ChallengeComposer.Target;
import com.pela.shared.domain.generator.GeneratorConfig;
import com.pela.shared.domain.generator.RuleBasedItemGenerator;
import com.pela.shared.domain.generator.TargetVocab;
import com.pela.shared.domain.generator.VocabEntry;
import com.pela.srs.application.port.in.ApplyReviewAnswersUseCase;
import com.pela.srs.application.port.in.ApplyReviewAnswersUseCase.ReviewAnswer;
import com.pela.srs.application.port.in.GetDueReviewCardsUseCase;
import com.pela.srs.application.port.in.ReviewPoolQueryUseCase;
import com.pela.gamification.application.port.in.StreakUseCase;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.stereotype.Service;

@Service
public class ChallengeService implements ChallengeUseCase {

    static final String CLOCK_SKEW_MINUTES = "sync.clock_skew_minutes";
    static final String OFFLINE_MAX_AGE_DAYS = "sync.offline_max_age_days";
    static final String STAR_BANDS = "star.bands";
    static final String WEEKLY_BONUS = "weekly.bonus_star_on_perfect";

    private final ChallengeStorePort store;
    private final ChallengeClock clock;
    private final ApplyReviewAnswersUseCase reviews;
    private final RecordSessionCompletedUseCase sessions;
    private final VocabularyCatalogUseCase vocabulary;
    private final LearnerLevelUseCase levels;
    private final SettingsPort settings;
    private final TransactionPort tx;
    private final ChallengeSelection selection;
    private final StreakUseCase streaks;

    ChallengeService(ChallengeStorePort store, ChallengeClock clock, ApplyReviewAnswersUseCase reviews,
            RecordSessionCompletedUseCase sessions, VocabularyCatalogUseCase vocabulary, LearnerLevelUseCase levels,
            SettingsPort settings, TransactionPort tx, ChallengeSelection selection, StreakUseCase streaks) {
        this.selection = selection;
        this.streaks = streaks;
        this.store = store;
        this.clock = clock;
        this.reviews = reviews;
        this.sessions = sessions;
        this.vocabulary = vocabulary;
        this.levels = levels;
        this.settings = settings;
        this.tx = tx;
    }

    @Override
    public OpenedChallenge daily(UUID userId) {
        return withWords(userId, openDaily(userId));
    }

    @Override
    public OpenedChallenge weekly(UUID userId) {
        return withWords(userId, openWeekly(userId));
    }

    private OpenedChallenge withWords(UUID userId, ChallengeSession session) {
        Set<UUID> ids = session.items().stream().map(i -> i.question().vocabId()).collect(Collectors.toSet());
        return new OpenedChallenge(session, vocabulary.wordDetails(userId, ids).stream()
                .collect(Collectors.toMap(WordDetail::vocabId, Function.identity())));
    }

    private ChallengeSession openDaily(UUID userId) {
        LocalDate today = clock.today(userId);
        var existing = store.findByDate(userId, today);
        if (existing.isPresent()) {
            if (existing.get().type() == ChallengeType.WEEKLY) {
                throw weeklyToday(today);
            }
            return existing.get();
        }
        var in = selection.inputs(userId);
        var plan = selection.plan(userId, today, in);
        if (plan.type() == ChallengeType.WEEKLY) {
            throw weeklyToday(today);
        }
        return create(userId, today, plan, in);
    }

    private ChallengeSession openWeekly(UUID userId) {
        LocalDate today = clock.today(userId);
        if (ChallengePolicy.typeOn(today) != ChallengeType.WEEKLY) {
            throw new ConflictException("WEEKLY_NOT_TODAY", "The Weekly Challenge is available on Sundays",
                    Map.of("nextWeeklyDate", ChallengePolicy.nextWeeklyDate(today).toString()));
        }
        var existing = store.findByDate(userId, today);
        if (existing.isPresent()) {
            return existing.get();
        }
        var in = selection.inputs(userId);
        // K9: không đủ từ cho Weekly thì phiên Chủ nhật này là Daily
        return create(userId, today, selection.plan(userId, today, in), in);
    }

    private static ConflictException weeklyToday(LocalDate today) {
        return new ConflictException("WEEKLY_TODAY", "Today's challenge is the Weekly Challenge",
                Map.of("date", today.toString()));
    }

    @Override
    public CompletedChallenge complete(UUID userId, UUID sessionId, List<Answer> answers) {
        ChallengeSession session = store.findById(userId, sessionId)
                .orElseThrow(() -> new NotFoundException("CHALLENGE_NOT_FOUND", "Challenge not found", null));
        if (session.isCompleted()) {
            // K10: nộp lại phiên đã hoàn thành → kết quả đã lưu, không tính lại
            return replay(userId, session);
        }
        var sameDay = store.findByDate(userId, session.challengeDate());
        if (sameDay.isPresent() && !sameDay.get().sessionId().equals(sessionId) && sameDay.get().isCompleted()) {
            throw alreadyCompleted(sameDay.get());
        }
        return finish(userId, session, answers, clock.now(), true, false);
    }

    @Override
    public CompletedChallenge completeOffline(UUID userId, OfflineCommand c) {
        var stored = store.findById(userId, c.sessionId());
        if (stored.isPresent() && stored.get().isCompleted()) {
            return replay(userId, stored.get());
        }
        Instant now = clock.now();
        if (c.completedAt().isAfter(now.plus(Duration.ofMinutes(settings.requiredInt(CLOCK_SKEW_MINUTES))))) {
            throw OfflineSessions.invalid("completedAt");
        }
        Instant completedAt = c.completedAt().isAfter(now) ? now : c.completedAt();
        if (completedAt.isBefore(now.minus(Duration.ofDays(settings.requiredInt(OFFLINE_MAX_AGE_DAYS))))) {
            throw new ValidationFailedException("OFFLINE_SESSION_EXPIRED", "Session was completed too long ago", null);
        }
        boolean generatedOffline = c.offlineSession() != null;
        ChallengeSession session = generatedOffline
                ? OfflineSessions.build(userId, c.sessionId(), c.offlineSession(), clock.dateOf(userId, completedAt),
                        ids -> vocabulary.entriesVisibleTo(userId, ids), now)
                : stored.orElseThrow(() -> new NotFoundException("CHALLENGE_NOT_FOUND", "Challenge not found", null));
        var sameDay = store.findByDate(userId, session.challengeDate());
        if (sameDay.isPresent() && sameDay.get().isCompleted()) {
            return replay(userId, sameDay.get()); // BR-5, K36: mỗi ngày một phiên
        }
        if (generatedOffline && !selection.isPossible(session.type(),
                session.items().stream().map(i -> i.question().vocabId()).toList(), availableForDaily(userId))) {
            throw OfflineSessions.invalid("items");
        }
        return finish(userId, session, c.answers(), completedAt, c.countStreak(), generatedOffline);
    }

    /** Số từ khác nhau có thể vào Daily: kho của cấp hiện tại và thẻ trong pool. */
    private int availableForDaily(UUID userId) {
        Set<UUID> ids = new HashSet<>(selection.inputs(userId).poolIds());
        levels.currentLevel(userId).ifPresent(level -> vocabulary.levelVocabulary(level.name())
                .forEach(v -> ids.add(v.vocabId())));
        return ids.size();
    }

    /** Chấm và ghi một phiên; {@code replaceStored} = phiên do app sinh, thay phiên còn dở cùng ngày (nếu có). */
    private CompletedChallenge finish(UUID userId, ChallengeSession session, List<Answer> answers, Instant completedAt,
            boolean countStreak, boolean replaceStored) {
        UUID sessionId = session.sessionId();
        Map<UUID, Answer> byItem = new HashMap<>();
        answers.stream().filter(a -> a.answer() != null && !a.answer().isBlank())
                .forEach(a -> byItem.put(a.itemId(), a));
        long unanswered = session.items().stream().filter(i -> !byItem.containsKey(i.question().questionId())).count();
        if (unanswered > 0) {
            // Phiên chưa làm hết không phải phiên hoàn thành: không cộng sao, streak (BR-11) hay cập nhật SM-2
            throw new ValidationFailedException("CHALLENGE_INCOMPLETE", "Every question must be answered before completing",
                    Map.of("total", session.items().size(), "unanswered", unanswered));
        }
        List<ChallengeItem> graded = new ArrayList<>();
        List<ReviewAnswer> reviewAnswers = new ArrayList<>();
        int correct = 0;
        for (ChallengeItem item : session.items()) {
            AssessmentQuestion q = item.question();
            Answer a = byItem.get(q.questionId());
            // BR-23: chấm lại từ đáp án thô và câu đã phát
            boolean ok = q.isCorrect(a.answer());
            Instant at = a.answeredAt() == null || a.answeredAt().isAfter(completedAt) ? completedAt : a.answeredAt();
            graded.add(new ChallengeItem(item.position(), item.source(), q, ok, a.answer(), at));
            reviewAnswers.add(new ReviewAnswer(q.vocabId(), ok, at));
            if (ok) {
                correct++;
            }
        }
        int total = session.items().size();
        int stars = ChallengePolicy.stars(session.type(), correct, total, starBands(),
                Boolean.parseBoolean(settings.string(WEEKLY_BONUS).orElse("true")));
        int correctCount = correct;
        return tx.inTransaction(() -> {
            if (replaceStored) {
                store.deleteInProgress(userId, session.challengeDate());
                if (!store.insert(session)) {
                    return replay(userId, store.findByDate(userId, session.challengeDate())
                            .filter(ChallengeSession::isCompleted)
                            .orElseThrow(() -> new ConflictException("SESSION_ID_CONFLICT", "sessionId is already used",
                                    null)));
                }
            }
            if (!store.complete(sessionId, stars, completedAt)) {
                // Gửi trùng đồng thời: trả kết quả của lần đã ghi
                return replay(userId, store.findById(userId, sessionId).orElseThrow());
            }
            store.saveAnswers(sessionId, graded);
            var applied = reviews.apply(userId, sessionId, reviewAnswers);
            var recorded = sessions.record(new RecordSessionCompletedUseCase.Command(userId,
                    session.type() == ChallengeType.WEEKLY ? SessionSource.WEEKLY : SessionSource.DAILY, sessionId,
                    stars, stars, completedAt, null, countStreak));
            return new CompletedChallenge(sessionId, session.type().db(), correctCount, total, stars,
                    session.type().maxStars(), recorded.currentStreak(), applied.applied(),
                    Stream.concat(applied.newBadgeIds().stream(), recorded.newBadgeIds().stream()).toList(),
                    recorded.unlockedTopicIds(), false, ChallengeSession.reviewWords(graded));
        });
    }

    private CompletedChallenge replay(UUID userId, ChallengeSession s) {
        return new CompletedChallenge(s.sessionId(), s.type().db(), s.correctCount(), s.items().size(),
                s.starsEarned() == null ? 0 : s.starsEarned(), s.type().maxStars(),
                streaks.streak(userId).currentStreak(), 0, List.of(), List.of(), true,
                ChallengeSession.reviewWords(s.items()));
    }

    private ChallengeSession create(UUID userId, LocalDate date, ChallengeSelection.Plan plan,
            ChallengeSelection.Inputs in) {
        ChallengeType type = plan.type();
        CefrLevel level = levels.currentLevel(userId).orElseThrow(() -> new ConflictException("ONBOARDING_INCOMPLETE",
                "Learner has no CEFR level yet", null));
        int seed = ChallengePolicy.seed(userId, date, type);
        List<VocabEntry> levelWords = vocabulary.levelVocabulary(level.name());
        List<Target> targets;
        if (type == ChallengeType.WEEKLY) {
            targets = plan.weeklyTargets();
        } else {
            Set<UUID> inPool = new HashSet<>(in.poolIds());
            List<UUID> newVocab = levelWords.stream().map(VocabEntry::vocabId).filter(v -> !inPool.contains(v))
                    .toList();
            targets = ChallengeComposer.compose(seed, selection.size(userId, type), ChallengeComposer.Mode.DAILY,
                    in.due(), in.poolIds(), newVocab);
        }
        if (targets.isEmpty()) {
            throw new ConflictException("NO_CHALLENGE_CONTENT", "There is no vocabulary to build the challenge from",
                    null);
        }

        Map<UUID, VocabEntry> entries = new LinkedHashMap<>();
        levelWords.forEach(v -> entries.put(v.vocabId(), v));
        vocabulary.entries(targets.stream().map(Target::vocabId).filter(id -> !entries.containsKey(id)).toList())
                .forEach(v -> entries.put(v.vocabId(), v));
        List<TargetVocab> targetVocab = targets.stream().filter(t -> entries.containsKey(t.vocabId()))
                .map(t -> new TargetVocab(entries.get(t.vocabId()), t.source())).toList();
        var generated = RuleBasedItemGenerator.generateItems(seed, targetVocab, new ArrayList<>(entries.values()),
                GeneratorConfig.defaults());
        List<ChallengeItem> items = new ArrayList<>();
        for (var g : generated) {
            items.add(new ChallengeItem(g.position(), g.source(), AssessmentQuestion.of(g, entries.get(g.vocabId())),
                    null, null, null));
        }
        UUID sessionId = com.pela.shared.domain.generator.Mulberry32.deterministicQuestionId(seed, 0);
        ChallengeSession session = new ChallengeSession(sessionId, userId, type, date, ChallengeSession.IN_PROGRESS,
                null, clock.now(), null, items);
        if (!store.insert(session)) {
            // Hai thiết bị mở cùng lúc: dùng phiên đã lưu (BR-5)
            return store.findByDate(userId, date).orElseThrow();
        }
        return session;
    }

    private List<double[]> starBands() {
        List<?> raw = settings.requiredJson(STAR_BANDS, List.class);
        return raw.stream().map(o -> (Map<?, ?>) o)
                .map(m -> new double[] {((Number) m.get("min_pct")).doubleValue(), ((Number) m.get("stars")).doubleValue()})
                .toList();
    }

    private static ConflictException alreadyCompleted(ChallengeSession s) {
        return new ConflictException("ALREADY_COMPLETED", "This challenge has already been submitted",
                Map.of("starsEarned", s.starsEarned() == null ? 0 : s.starsEarned(), "correctCount", s.correctCount(),
                        "totalCount", s.items().size()));
    }
}
