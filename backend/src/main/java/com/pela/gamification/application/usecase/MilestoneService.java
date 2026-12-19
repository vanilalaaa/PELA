package com.pela.gamification.application.usecase;

import com.pela.gamification.application.port.in.MilestoneUseCase;
import com.pela.gamification.application.port.out.GamificationStorePort;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class MilestoneService implements MilestoneUseCase {

    static final int MAX_IDS = 100;

    private final GamificationStorePort store;
    private final GamificationClock clock;

    public MilestoneService(GamificationStorePort store, GamificationClock clock) {
        this.store = store;
        this.clock = clock;
    }

    @Override
    public List<Milestone> pending(UUID userId) {
        return store.pendingMilestones(userId);
    }

    @Override
    public void markSeen(UUID userId, List<UUID> milestoneIds) {
        if (milestoneIds == null || milestoneIds.isEmpty() || milestoneIds.size() > MAX_IDS
                || milestoneIds.stream().anyMatch(java.util.Objects::isNull)) {
            throw new ValidationFailedException("milestoneIds must contain 1-" + MAX_IDS + " ids");
        }
        store.markMilestonesSeen(userId, milestoneIds, clock.now());
    }
}
