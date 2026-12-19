package com.pela.onboarding.application.port.in;

import java.util.OptionalInt;
import java.util.UUID;

/** Thời gian học mỗi ngày từ hồ sơ (Onboarding.Profile.Store) để định cỡ Daily/Weekly Challenge. */
public interface LearnerPreferencesUseCase {

    OptionalInt dailyGoalMinutes(UUID userId);
}
