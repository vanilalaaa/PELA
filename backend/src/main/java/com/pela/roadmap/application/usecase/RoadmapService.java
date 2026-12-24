package com.pela.roadmap.application.usecase;

import com.pela.identity.application.port.in.LearnerLevelUseCase;
import com.pela.roadmap.application.port.in.RoadmapUseCase;
import com.pela.roadmap.application.port.out.RoadmapReadPort;
import com.pela.roadmap.application.port.out.RoadmapReadPort.LevelContent;
import com.pela.roadmap.domain.RoadmapPolicy;
import com.pela.roadmap.domain.RoadmapPolicy.FinalTestConfig;
import com.pela.roadmap.domain.RoadmapPolicy.TopicView;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.domain.CefrLevel;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class RoadmapService implements RoadmapUseCase {

    static final String QUESTION_COUNT = "final_test.question_count";
    static final String MAX_ATTEMPTS = "final_test.max_attempts_per_cycle";
    static final String UNLOCK_STARS = "final_test.unlock_stars";

    private final RoadmapReadPort read;
    private final LearnerLevelUseCase levels;
    private final SettingsPort settings;

    public RoadmapService(RoadmapReadPort read, LearnerLevelUseCase levels, SettingsPort settings) {
        this.read = read;
        this.levels = levels;
        this.settings = settings;
    }

    @Override
    public Roadmap roadmap(UUID userId, CefrLevel level) {
        CefrLevel current = currentLevel(userId);
        CefrLevel shown = level == null ? current : level;
        return new Roadmap(shown, current, build(userId, shown, current));
    }

    @Override
    public TopicView topic(UUID userId, UUID topicId) {
        LevelContent content = read.levelOfTopic(userId, topicId).orElseThrow(RoadmapService::topicNotFound);
        return build(content, currentLevel(userId)).stream()
                .filter(t -> t.topicId().equals(topicId)).findFirst().orElseThrow(RoadmapService::topicNotFound);
    }

    List<TopicView> build(UUID userId, CefrLevel level, CefrLevel current) {
        return build(read.level(userId, level), current);
    }

    List<TopicView> build(LevelContent content, CefrLevel current) {
        return RoadmapPolicy.topics(content.level(), current, content.topics(), content.lessons(),
                content.topicProgress(), content.lessonProgress(), content.attemptsInCycle(), finalTestConfig());
    }

    FinalTestConfig finalTestConfig() {
        return new FinalTestConfig(settings.requiredInt(QUESTION_COUNT), settings.requiredInt(MAX_ATTEMPTS),
                settings.requiredInt(UNLOCK_STARS), settings.requiredDouble(FinalTestService.PASS_PERCENT));
    }

    CefrLevel currentLevel(UUID userId) {
        return levels.currentLevel(userId).orElseThrow(() -> new ConflictException("ONBOARDING_INCOMPLETE",
                "Learner has no CEFR level yet", null));
    }

    static NotFoundException topicNotFound() {
        return new NotFoundException("TOPIC_NOT_FOUND", "Topic not found", null);
    }
}
