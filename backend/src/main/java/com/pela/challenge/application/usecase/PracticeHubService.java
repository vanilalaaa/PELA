package com.pela.challenge.application.usecase;

import com.pela.challenge.application.port.in.ChallengeStatusUseCase;
import com.pela.challenge.application.port.in.PracticeHubUseCase;
import com.pela.challenge.application.port.out.ChallengeStorePort;
import com.pela.challenge.domain.ChallengePolicy;
import com.pela.challenge.domain.ChallengeType;
import com.pela.onboarding.application.port.in.LearnerPreferencesUseCase;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.srs.application.port.in.GetDueReviewCardsUseCase;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class PracticeHubService implements PracticeHubUseCase, ChallengeStatusUseCase {

    private final ChallengeStorePort store;
    private final ChallengeClock clock;
    private final GetDueReviewCardsUseCase dueCards;
    private final LearnerPreferencesUseCase preferences;
    private final SettingsPort settings;

    public PracticeHubService(ChallengeStorePort store, ChallengeClock clock, GetDueReviewCardsUseCase dueCards,
            LearnerPreferencesUseCase preferences, SettingsPort settings) {
        this.store = store;
        this.clock = clock;
        this.dueCards = dueCards;
        this.preferences = preferences;
        this.settings = settings;
    }

    @Override
    public PracticeHub hub(UUID userId) {
        return new PracticeHub(today(userId), dueCards.dueCards(userId, 1, 1).total());
    }

    @Override
    public TodayChallenge today(UUID userId) {
        LocalDate date = clock.today(userId);
        ChallengeType type = ChallengePolicy.typeOn(date);
        LocalDate nextWeekly = ChallengePolicy.nextWeeklyDate(date);
        return store.findByDate(userId, date)
                .map(s -> new TodayChallenge(date, s.type().db(), s.sessionId(), s.status(), s.items().size(),
                        s.answeredCount(), s.starsEarned(), s.type().maxStars(), nextWeekly))
                .orElseGet(() -> new TodayChallenge(date, type.db(), null, "not_started", expectedSize(userId, type), 0,
                        null, type.maxStars(), nextWeekly));
    }

    private int expectedSize(UUID userId, ChallengeType type) {
        Map<?, ?> raw = settings.requiredJson(type == ChallengeType.WEEKLY ? ChallengeService.WEEKLY_SIZE
                : ChallengeService.DAILY_SIZE, Map.class);
        Map<String, Integer> sizes = new HashMap<>();
        raw.forEach((k, v) -> sizes.put(k.toString(), ((Number) v).intValue()));
        return ChallengePolicy.size(sizes, preferences.dailyGoalMinutes(userId).stream().boxed().findFirst().orElse(null));
    }
}
