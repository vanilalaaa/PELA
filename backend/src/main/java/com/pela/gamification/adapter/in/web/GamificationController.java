package com.pela.gamification.adapter.in.web;

import com.pela.gamification.application.port.in.BadgeUseCase;
import com.pela.gamification.application.port.in.BadgeUseCase.BadgeView;
import com.pela.gamification.application.port.in.LeaderboardUseCase;
import com.pela.gamification.application.port.in.LeaderboardUseCase.LeaderboardView;
import com.pela.gamification.application.port.in.LeaderboardUseCase.Period;
import com.pela.gamification.application.port.in.LeaderboardUseCase.Scope;
import com.pela.gamification.application.port.in.MilestoneUseCase;
import com.pela.gamification.application.port.in.MilestoneUseCase.Milestone;
import com.pela.gamification.application.port.in.StreakUseCase;
import com.pela.gamification.application.port.in.StreakUseCase.StreakHistory;
import com.pela.gamification.application.port.in.StreakUseCase.StreakView;
import com.pela.shared.adapter.in.web.CurrentUserId;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** UC-12, UC-13: bảng xếp hạng, streak, huy hiệu, mốc chúc mừng. Chỉ map request ↔ use case (userId từ JWT, SEC-4). */
@RestController
@RequestMapping("/v1")
public class GamificationController {

    public record FeaturedBadgesRequest(List<UUID> badgeIds) {
    }

    public record FeaturedBadgesResponse(List<UUID> badgeIds) {
    }

    public record MilestonesSeenRequest(List<UUID> milestoneIds) {
    }

    private final LeaderboardUseCase leaderboard;
    private final StreakUseCase streak;
    private final BadgeUseCase badges;
    private final MilestoneUseCase milestones;

    public GamificationController(LeaderboardUseCase leaderboard, StreakUseCase streak, BadgeUseCase badges,
            MilestoneUseCase milestones) {
        this.leaderboard = leaderboard;
        this.streak = streak;
        this.badges = badges;
        this.milestones = milestones;
    }

    @GetMapping("/leaderboard")
    public LeaderboardView leaderboard(@CurrentUserId UUID userId,
            @RequestParam(defaultValue = "friends") String scope,
            @RequestParam(defaultValue = "weekly") String period) {
        Scope s = switch (scope) {
            case "friends" -> Scope.FRIENDS;
            case "global" -> Scope.GLOBAL;
            default -> throw new ValidationFailedException("scope must be friends or global");
        };
        Period p = switch (period) {
            case "weekly" -> Period.WEEKLY;
            case "all_time" -> Period.ALL_TIME;
            default -> throw new ValidationFailedException("period must be weekly or all_time");
        };
        return leaderboard.leaderboard(userId, s, p);
    }

    @GetMapping("/streak")
    public StreakView streak(@CurrentUserId UUID userId) {
        return streak.streak(userId);
    }

    @PostMapping("/streak/restore")
    public StreakView restore(@CurrentUserId UUID userId) {
        return streak.restore(userId);
    }

    @GetMapping("/streak/history")
    public StreakHistory history(@CurrentUserId UUID userId, @RequestParam(required = false) String month) {
        YearMonth m = null;
        if (month != null) {
            try {
                m = YearMonth.parse(month);
            } catch (DateTimeParseException e) {
                throw new ValidationFailedException("month must be YYYY-MM");
            }
        }
        return streak.history(userId, m);
    }

    @GetMapping("/badges")
    public List<BadgeView> badges(@CurrentUserId UUID userId) {
        return badges.badges(userId);
    }

    @PutMapping("/profile/featured-badges")
    public FeaturedBadgesResponse featured(@CurrentUserId UUID userId, @RequestBody FeaturedBadgesRequest body) {
        return new FeaturedBadgesResponse(badges.setFeatured(userId, body.badgeIds()));
    }

    @GetMapping("/milestones/pending")
    public List<Milestone> pending(@CurrentUserId UUID userId) {
        return milestones.pending(userId);
    }

    @PostMapping("/milestones/seen")
    public ResponseEntity<Void> seen(@CurrentUserId UUID userId, @RequestBody MilestonesSeenRequest body) {
        milestones.markSeen(userId, body.milestoneIds());
        return ResponseEntity.noContent().build();
    }
}
