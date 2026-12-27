package com.pela.challenge.application.usecase;

import com.pela.challenge.domain.ChallengePolicy;
import com.pela.challenge.domain.ChallengeType;
import com.pela.onboarding.application.port.in.LearnerPreferencesUseCase;
import com.pela.roadmap.application.port.in.VocabularyCatalogUseCase;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.domain.generator.ChallengeComposer;
import com.pela.shared.domain.generator.ChallengeComposer.DueVocab;
import com.pela.shared.domain.generator.ChallengeComposer.Target;
import com.pela.srs.application.port.in.GetDueReviewCardsUseCase;
import com.pela.srs.application.port.in.ReviewPoolQueryUseCase;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Chọn loại và bộ từ của Challenge hôm nay (UC-21, UC-22, K9). Chủ nhật phát Weekly; nếu thẻ ôn + từ đã học trong
 * Lesson có ít hơn {@code challenge.weekly.min_words} từ khác nhau thì Chủ nhật đó phát Daily.
 */
@Component
class ChallengeSelection {

    static final String DAILY_SIZE = "challenge.daily.size_by_minutes";
    static final String WEEKLY_SIZE = "challenge.weekly.size_by_minutes";
    static final String WEEKLY_MIN_WORDS = "challenge.weekly.min_words";

    private final GetDueReviewCardsUseCase dueCards;
    private final ReviewPoolQueryUseCase pool;
    private final VocabularyCatalogUseCase vocabulary;
    private final LearnerPreferencesUseCase preferences;
    private final SettingsPort settings;

    ChallengeSelection(GetDueReviewCardsUseCase dueCards, ReviewPoolQueryUseCase pool,
            VocabularyCatalogUseCase vocabulary, LearnerPreferencesUseCase preferences, SettingsPort settings) {
        this.dueCards = dueCards;
        this.pool = pool;
        this.vocabulary = vocabulary;
        this.preferences = preferences;
        this.settings = settings;
    }

    /** Thẻ ôn và từ đã học của learner, đọc một lần cho cả việc chọn loại và chọn từ. */
    record Inputs(List<DueVocab> due, List<UUID> poolIds, List<UUID> learnedNotInPool) {
    }

    record Plan(ChallengeType type, List<Target> weeklyTargets) {
    }

    Inputs inputs(UUID userId) {
        // SM2.DueList.Reuse: cùng hàm với GET /review-cards/due (đã gồm từ dùng sai ở Writing, BR-9)
        List<DueVocab> due = dueCards.dueCards(userId, 1, GetDueReviewCardsUseCase.MAX_LIMIT).items().stream()
                .map(c -> new DueVocab(c.vocabId(), c.weak() || c.needsReinforcement())).toList();
        List<UUID> poolIds = pool.poolVocabIds(userId);
        Set<UUID> inPool = new HashSet<>(poolIds);
        List<UUID> learned = vocabulary.learnedLessonVocabIds(userId).stream().filter(v -> !inPool.contains(v))
                .toList();
        return new Inputs(due, poolIds, learned);
    }

    int size(UUID userId, ChallengeType type) {
        return ChallengePolicy.size(sizes(type == ChallengeType.WEEKLY ? WEEKLY_SIZE : DAILY_SIZE),
                preferences.dailyGoalMinutes(userId).stream().boxed().findFirst().orElse(null));
    }

    /** Phiên do app sinh có đúng luật chọn từ và cỡ bài không (BR-23). */
    boolean isPossible(ChallengeType type, List<UUID> vocabIds, int availableDaily) {
        return ChallengePolicy.isPossibleSelection(type, vocabIds,
                sizes(type == ChallengeType.WEEKLY ? WEEKLY_SIZE : DAILY_SIZE), settings.requiredInt(WEEKLY_MIN_WORDS),
                availableDaily);
    }

    /** K9: Chủ nhật đủ từ → Weekly (kèm bộ từ đã chọn); thiếu hoặc ngày thường → Daily. */
    Plan plan(UUID userId, LocalDate date, Inputs in) {
        if (ChallengePolicy.typeOn(date) != ChallengeType.WEEKLY) {
            return new Plan(ChallengeType.DAILY, List.of());
        }
        int seed = ChallengePolicy.seed(userId, date, ChallengeType.WEEKLY);
        List<Target> targets = ChallengeComposer.compose(seed, size(userId, ChallengeType.WEEKLY),
                ChallengeComposer.Mode.WEEKLY, in.due(), in.poolIds(), List.of(), in.learnedNotInPool());
        int min = settings.requiredInt(WEEKLY_MIN_WORDS);
        return ChallengeComposer.distinctVocabCount(targets) >= min ? new Plan(ChallengeType.WEEKLY, targets)
                : new Plan(ChallengeType.DAILY, List.of());
    }

    private Map<String, Integer> sizes(String key) {
        Map<?, ?> raw = settings.requiredJson(key, Map.class);
        Map<String, Integer> result = new HashMap<>();
        raw.forEach((k, v) -> result.put(k.toString(), ((Number) v).intValue()));
        return result;
    }
}
