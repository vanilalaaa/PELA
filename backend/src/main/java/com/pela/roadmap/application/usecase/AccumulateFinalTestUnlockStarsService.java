package com.pela.roadmap.application.usecase;

import com.pela.roadmap.application.port.in.AccumulateFinalTestUnlockStarsUseCase;
import com.pela.roadmap.application.port.out.TopicProgressPort;
import com.pela.roadmap.application.port.out.TopicProgressPort.LockedTopic;
import com.pela.roadmap.domain.FinalTestUnlockCounter;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class AccumulateFinalTestUnlockStarsService implements AccumulateFinalTestUnlockStarsUseCase {

    static final String UNLOCK_STARS_SETTING = "final_test.unlock_stars";

    private final TopicProgressPort topics;
    private final SettingsPort settings;
    private final ClockPort clock;

    public AccumulateFinalTestUnlockStarsService(TopicProgressPort topics, SettingsPort settings, ClockPort clock) {
        this.topics = topics;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public List<UUID> accumulate(UUID userId, UnlockStarSource source, int stars, UUID lessonId) {
        if (source == UnlockStarSource.LESSON && lessonId == null) {
            throw new ValidationFailedException("lessonId is required for lesson stars");
        }
        List<UUID> granted = new ArrayList<>();
        if (stars <= 0) {
            return granted;
        }
        int threshold = settings.requiredInt(UNLOCK_STARS_SETTING);
        for (LockedTopic t : topics.lockLockedTopics(userId, source == UnlockStarSource.LESSON ? lessonId : null)) {
            FinalTestUnlockCounter.Outcome o = FinalTestUnlockCounter.add(t.starsSinceLock(), stars, threshold);
            if (o.attemptGranted()) {
                if (topics.grantAttempt(userId, t.topicId(), stars, threshold, clock.now())) {
                    granted.add(t.topicId());
                }
            } else {
                topics.updateCounter(userId, t.topicId(), o.counter());
            }
        }
        return granted;
    }
}
