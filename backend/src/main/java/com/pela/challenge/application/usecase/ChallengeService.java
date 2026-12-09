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
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.domain.CefrLevel;
import com.pela.shared.domain.assessment.AssessmentQuestion;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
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
import org.springframework.stereotype.Service;

@Service
public class ChallengeService implements ChallengeUseCase {

    static final String DAILY_SIZE = "challenge.daily.size_by_minutes";
    static final String WEEKLY_SIZE = "challenge.weekly.size_by_minutes";
    static final String STAR_BANDS = "star.bands";
    static final String WEEKLY_BONUS = "weekly.bonus_star_on_perfect";

    private final ChallengeStorePort store;
    private final ChallengeClock clock;
    private final GetDueReviewCardsUseCase dueCards;
    private final ReviewPoolQueryUseCase pool;
    private final ApplyReviewAnswersUseCase reviews;
    private final RecordSessionCompletedUseCase sessions;
    private final VocabularyCatalogUseCase vocabulary;
    private final LearnerLevelUseCase levels;
    private final LearnerPreferencesUseCase preferences;
    private final SettingsPort settings;
    private final TransactionPort tx;

    public ChallengeService(ChallengeStorePort store, ChallengeClock clock, GetDueReviewCardsUseCase dueCards,
            ReviewPoolQueryUseCase pool, ApplyReviewAnswersUseCase reviews, RecordSessionCompletedUseCase sessions,
            VocabularyCatalogUseCase vocabulary, LearnerLevelUseCase levels, LearnerPreferencesUseCase preferences,
            SettingsPort settings, TransactionPort tx) {
        this.store = store;
        this.clock = clock;
        this.dueCards = dueCards;
        this.pool = pool;
        this.reviews = reviews;
        this.sessions = sessions;
        this.vocabulary = vocabulary;
        this.levels = levels;
        this.preferences = preferences;
        this.settings = settings;
        this.tx = tx;
    }

    @Override
    public ChallengeSession daily(UUID userId) {
        LocalDate today = clock.today(userId);
        if (ChallengePolicy.typeOn(today) == ChallengeType.WEEKLY) {
            throw new ConflictException("WEEKLY_TODAY", "Today's challenge is the Weekly Challenge",
                    Map.of("date", today.toString()));
        }
        return getOrCreate(userId, today, ChallengeType.DAILY);
    }

    @Override
    public ChallengeSession weekly(UUID userId) {
        LocalDate today = clock.today(userId);
        if (ChallengePolicy.typeOn(today) != ChallengeType.WEEKLY) {
            throw new ConflictException("WEEKLY_NOT_TODAY", "The Weekly Challenge is available on Sundays",
                    Map.of("nextWeeklyDate", ChallengePolicy.nextWeeklyDate(today).toString()));
        }
        return getOrCreate(userId, today, ChallengeType.WEEKLY);
    }

    @Override
    public CompletedChallenge complete(UUID userId, UUID sessionId, List<Answer> answers) {
        ChallengeSession session = store.findById(userId, sessionId)
                .orElseThrow(() -> new NotFoundException("CHALLENGE_NOT_FOUND", "Challenge not found", null));
        if (session.isCompleted()) {
            throw alreadyCompleted(session);
        }
        Instant now = clock.now();
        Map<UUID, Answer> byItem = new HashMap<>();
        answers.forEach(a -> byItem.put(a.itemId(), a));
        List<ChallengeItem> graded = new ArrayList<>();
        List<ReviewAnswer> reviewAnswers = new ArrayList<>();
        int correct = 0;
        for (ChallengeItem item : session.items()) {
            AssessmentQuestion q = item.question();
            Answer a = byItem.get(q.questionId());
            // BR-23: chấm lại từ đáp án thô và câu đã phát; câu không trả lời tính sai
            boolean ok = a != null && q.isCorrect(a.answer());
            Instant at = a == null || a.answeredAt() == null || a.answeredAt().isAfter(now) ? now : a.answeredAt();
            graded.add(new ChallengeItem(item.position(), item.source(), q, ok, a == null ? null : a.answer(),
                    a == null ? null : at));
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
            if (!store.complete(sessionId, stars, now)) {
                throw alreadyCompleted(store.findById(userId, sessionId).orElseThrow());
            }
            store.saveAnswers(sessionId, graded);
            var applied = reviews.apply(userId, sessionId, reviewAnswers);
            var recorded = sessions.record(new RecordSessionCompletedUseCase.Command(userId,
                    session.type() == ChallengeType.WEEKLY ? SessionSource.WEEKLY : SessionSource.DAILY, sessionId,
                    stars, stars, now, null));
            return new CompletedChallenge(sessionId, session.type().db(), correctCount, total, stars,
                    session.type().maxStars(), recorded.currentStreak(), applied.applied(), recorded.newBadgeIds(),
                    recorded.unlockedTopicIds());
        });
    }

    private ChallengeSession getOrCreate(UUID userId, LocalDate date, ChallengeType type) {
        var existing = store.findByDate(userId, date);
        if (existing.isPresent()) {
            return existing.get();
        }
        CefrLevel level = levels.currentLevel(userId).orElseThrow(() -> new ConflictException("ONBOARDING_INCOMPLETE",
                "Learner has no CEFR level yet", null));
        int seed = ChallengePolicy.seed(userId, date, type);
        int size = ChallengePolicy.size(sizes(type == ChallengeType.WEEKLY ? WEEKLY_SIZE : DAILY_SIZE),
                preferences.dailyGoalMinutes(userId).stream().boxed().findFirst().orElse(null));

        // SM2.DueList.Reuse: cùng hàm với GET /review-cards/due (đã gồm từ dùng sai ở Writing, BR-9)
        List<DueVocab> due = dueCards.dueCards(userId, 1, GetDueReviewCardsUseCase.MAX_LIMIT).items().stream()
                .map(c -> new DueVocab(c.vocabId(), c.weak() || c.needsReinforcement())).toList();
        List<UUID> poolIds = pool.poolVocabIds(userId);
        List<VocabEntry> levelWords = vocabulary.levelVocabulary(level.name());
        Set<UUID> inPool = new HashSet<>(poolIds);
        List<UUID> newVocab = levelWords.stream().map(VocabEntry::vocabId).filter(v -> !inPool.contains(v)).toList();
        List<Target> targets = ChallengeComposer.compose(seed, size,
                type == ChallengeType.WEEKLY ? ChallengeComposer.Mode.WEEKLY : ChallengeComposer.Mode.DAILY, due,
                poolIds, newVocab);
        if (targets.isEmpty()) {
            throw new ConflictException(type == ChallengeType.WEEKLY ? "NO_REVIEW_VOCABULARY" : "NO_CHALLENGE_CONTENT",
                    "There is no vocabulary to build the challenge from", null);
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

    private Map<String, Integer> sizes(String key) {
        Map<?, ?> raw = settings.requiredJson(key, Map.class);
        Map<String, Integer> result = new HashMap<>();
        raw.forEach((k, v) -> result.put(k.toString(), ((Number) v).intValue()));
        return result;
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
