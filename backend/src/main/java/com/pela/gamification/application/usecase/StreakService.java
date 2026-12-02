package com.pela.gamification.application.usecase;

import com.pela.gamification.application.port.in.StreakUseCase;
import com.pela.gamification.application.port.out.GamificationStorePort;
import com.pela.gamification.domain.StreakPolicy;
import com.pela.gamification.domain.StreakState;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.TransactionPort;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class StreakService implements StreakUseCase {

    static final String RESTORES_SETTING = "streak.restores_per_month";

    private final GamificationStorePort store;
    private final GamificationClock clock;
    private final SettingsPort settings;
    private final TransactionPort tx;

    public StreakService(GamificationStorePort store, GamificationClock clock, SettingsPort settings,
            TransactionPort tx) {
        this.store = store;
        this.clock = clock;
        this.settings = settings;
        this.tx = tx;
    }

    @Override
    public StreakView streak(UUID userId) {
        return view(store.findStreak(userId), clock.learnerToday(userId));
    }

    @Override
    public StreakView restore(UUID userId) {
        LocalDate today = clock.learnerToday(userId);
        int limit = settings.requiredInt(RESTORES_SETTING);
        StreakState restored = tx.inTransaction(() -> {
            StreakState before = store.lockStreak(userId);
            LocalDate missed = StreakPolicy.restorableDay(before, today);
            StreakState after = StreakPolicy.restore(before, today, limit);
            store.saveStreak(userId, after);
            store.markStreakDay(userId, missed, "restored");
            return after;
        });
        return view(restored, today);
    }

    @Override
    public StreakHistory history(UUID userId, YearMonth requested) {
        YearMonth month = requested != null ? requested : YearMonth.from(clock.learnerToday(userId));
        List<StreakDay> days = store.streakDays(userId, month.atDay(1), month.atEndOfMonth()).stream()
                .map(e -> new StreakDay(e.getKey(), e.getValue()))
                .toList();
        return new StreakHistory(month, days);
    }

    private StreakView view(StreakState s, LocalDate today) {
        int limit = settings.requiredInt(RESTORES_SETTING);
        int used = StreakPolicy.restoresUsedIn(s, today);
        LocalDate missed = StreakPolicy.restorableDay(s, today);
        return new StreakView(StreakPolicy.currentAt(s, today), s.longest(), s.lastActiveDate(),
                today.equals(s.lastActiveDate()),
                new RestoreInfo(missed != null && used < limit, missed, used, limit));
    }
}
