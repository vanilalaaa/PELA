package com.pela.gamification.application.port.in;

import java.util.UUID;

/** Số liệu tổng hợp của learner cho Trang chủ và hồ sơ (user_stats, streak). */
public interface LearnerStatsUseCase {

    Stats stats(UUID userId);

    record Stats(int starTotal, int currentStreak, int lessonsCompleted, int wordsMastered, int finalTestsPassed) {
    }
}
