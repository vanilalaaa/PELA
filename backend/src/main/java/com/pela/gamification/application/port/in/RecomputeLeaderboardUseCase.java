package com.pela.gamification.application.port.in;

/** BR-12: tính lại leaderboard_entry (tuần hiện tại + toàn thời gian) từ star_event. */
public interface RecomputeLeaderboardUseCase {

    /** Tính lại nếu lần tính gần nhất cũ hơn {@code leaderboard.recompute_minutes}. @return true nếu đã tính */
    boolean recomputeIfDue();

    void recompute();
}
