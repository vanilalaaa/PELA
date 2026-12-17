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
    private final ChallengeSelection selection;

    PracticeHubService(ChallengeStorePort store, ChallengeClock clock, GetDueReviewCardsUseCase dueCards,
            ChallengeSelection selection) {
        this.store = store;
        this.clock = clock;
        this.dueCards = dueCards;
        this.selection = selection;
    }

    @Override
    public PracticeHub hub(UUID userId) {
        return new PracticeHub(today(userId), dueCards.dueCards(userId, 1, 1).total());
    }

    @Override
    public TodayChallenge today(UUID userId) {
        LocalDate date = clock.today(userId);
        LocalDate nextWeekly = ChallengePolicy.nextWeeklyDate(date);
        return store.findByDate(userId, date)
                .map(s -> new TodayChallenge(date, s.type().db(), s.sessionId(), s.status(), s.items().size(),
                        s.answeredCount(), s.starsEarned(), s.type().maxStars(), nextWeekly))
                .orElseGet(() -> {
                    // K8, K9: loại thử thách hôm nay (Chủ nhật thiếu từ thì Daily)
                    ChallengeType type = ChallengePolicy.typeOn(date) == ChallengeType.WEEKLY
                            ? selection.plan(userId, date, selection.inputs(userId)).type() : ChallengeType.DAILY;
                    return new TodayChallenge(date, type.db(), null, "not_started", selection.size(userId, type), 0,
                            null, type.maxStars(), nextWeekly);
                });
    }
}
