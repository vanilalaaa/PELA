package com.pela.gamification.adapter.in.job;

import com.pela.gamification.application.port.in.RecomputeLeaderboardUseCase;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * BR-12: kiểm tra mỗi phút (pela.jobs.leaderboard-check-delay); use case chỉ tính lại khi lần trước cũ hơn
 * system_setting leaderboard.recompute_minutes (mặc định 15) hoặc vừa sang tuần mới.
 */
@Component
public class LeaderboardRecomputeJob {

    private static final Logger log = LoggerFactory.getLogger(LeaderboardRecomputeJob.class);

    private final RecomputeLeaderboardUseCase recompute;
    private final boolean enabled;

    public LeaderboardRecomputeJob(RecomputeLeaderboardUseCase recompute,
            @Value("${pela.jobs.enabled:true}") boolean enabled) {
        this.recompute = recompute;
        this.enabled = enabled;
    }

    @Scheduled(fixedDelayString = "${pela.jobs.leaderboard-check-delay:PT1M}")
    public void run() {
        if (!enabled) {
            return;
        }
        try {
            if (recompute.recomputeIfDue()) {
                log.info("Leaderboard recomputed");
            }
        } catch (RuntimeException e) {
            log.error("Leaderboard recompute failed: {}", e.getClass().getSimpleName());
        }
    }
}
