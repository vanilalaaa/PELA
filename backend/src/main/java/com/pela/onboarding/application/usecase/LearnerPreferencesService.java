package com.pela.onboarding.application.usecase;

import com.pela.onboarding.application.port.in.LearnerPreferencesUseCase;
import com.pela.onboarding.application.port.out.LearnerProfilePort;
import java.util.OptionalInt;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class LearnerPreferencesService implements LearnerPreferencesUseCase {

    private final LearnerProfilePort profiles;

    public LearnerPreferencesService(LearnerProfilePort profiles) {
        this.profiles = profiles;
    }

    @Override
    public OptionalInt dailyGoalMinutes(UUID userId) {
        return profiles.answers(userId)
                .filter(a -> a.dailyGoalMinutes() != null)
                .map(a -> OptionalInt.of(a.dailyGoalMinutes()))
                .orElse(OptionalInt.empty());
    }
}
