package com.pela.roadmap.application.usecase;

import com.pela.challenge.application.port.in.ChallengeStatusUseCase;
import com.pela.gamification.application.port.in.LearnerStatsUseCase;
import com.pela.notification.application.port.in.NotificationInboxUseCase;
import com.pela.roadmap.application.port.in.HomeSummaryUseCase;
import com.pela.roadmap.domain.RoadmapPolicy;
import com.pela.roadmap.domain.RoadmapPolicy.LessonView;
import com.pela.roadmap.domain.RoadmapPolicy.TopicView;
import com.pela.shared.domain.CefrLevel;
import com.pela.srs.application.port.in.GetDueReviewCardsUseCase;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class HomeSummaryService implements HomeSummaryUseCase {

    private final RoadmapService roadmap;
    private final LearnerStatsUseCase stats;
    private final GetDueReviewCardsUseCase dueCards;
    private final NotificationInboxUseCase notifications;
    private final ChallengeStatusUseCase challenges;

    public HomeSummaryService(RoadmapService roadmap, LearnerStatsUseCase stats, GetDueReviewCardsUseCase dueCards,
            NotificationInboxUseCase notifications, ChallengeStatusUseCase challenges) {
        this.challenges = challenges;
        this.roadmap = roadmap;
        this.stats = stats;
        this.dueCards = dueCards;
        this.notifications = notifications;
    }

    @Override
    public HomeSummary summary(UUID userId) {
        CefrLevel level = roadmap.currentLevel(userId);
        List<TopicView> topics = roadmap.build(userId, level, level);
        int total = 0;
        int done = 0;
        ContinueLesson next = null;
        for (TopicView t : topics) {
            for (LessonView l : t.lessons()) {
                total++;
                if (RoadmapPolicy.COMPLETED.equals(l.status())) {
                    done++;
                } else if (next == null && !RoadmapPolicy.LOCKED.equals(l.status())) {
                    next = new ContinueLesson(t.topicId(), t.name(), t.orderIndex(), l.lessonId(), l.orderIndex(),
                            t.lessons().size());
                }
            }
        }
        var s = stats.stats(userId);
        long due = dueCards.dueCards(userId, 1, 1).total();
        return new HomeSummary(level, s.starTotal(), s.currentStreak(), due, notifications.unreadCount(userId),
                new Progress(done, total), next, challenges.today(userId));
    }
}
