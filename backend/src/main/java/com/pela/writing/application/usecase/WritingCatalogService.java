package com.pela.writing.application.usecase;

import com.pela.identity.application.port.in.GetCurrentUserUseCase;
import com.pela.onboarding.application.port.in.LearnerInterestsUseCase;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.writing.application.port.in.WritingProgressUseCase;
import com.pela.writing.application.port.in.WritingTopicsUseCase;
import com.pela.writing.application.port.out.PromptCatalogPort;
import com.pela.writing.application.port.out.PromptCatalogPort.TopicCount;
import com.pela.writing.domain.TopicPreference;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** Chủ đề và tiến độ Writing tính từ kho đề đang dùng (Writing.Prompt.Select, SRS 4.2.3). */
@Service
public class WritingCatalogService implements WritingTopicsUseCase, WritingProgressUseCase {

    private final PromptCatalogPort catalog;
    private final LearnerInterestsUseCase interests;
    private final GetCurrentUserUseCase users;

    public WritingCatalogService(PromptCatalogPort catalog, LearnerInterestsUseCase interests,
            GetCurrentUserUseCase users) {
        this.catalog = catalog;
        this.interests = interests;
        this.users = users;
    }

    @Override
    public List<TopicItem> topics(UUID userId) {
        String level = users.currentUser(userId).cefrLevel();
        if (level == null || level.isBlank()) {
            throw new ValidationFailedException("LEVEL_REQUIRED", "Choose your CEFR level before choosing a topic", null);
        }
        List<String> liked = interests.interests(userId);
        return catalog.topics(userId, level).stream()
                .sorted(Comparator.comparingInt((TopicCount t) -> TopicPreference.rank(t.topic(), liked))
                        .thenComparing(TopicCount::topic))
                .map(t -> new TopicItem(t.topic(), t.promptCount(), t.gradedCount(),
                        TopicPreference.rank(t.topic(), liked) != Integer.MAX_VALUE))
                .toList();
    }

    @Override
    public LevelProgress progress(UUID userId, String cefrLevel) {
        List<TopicCount> topics = catalog.topics(userId, cefrLevel);
        return new LevelProgress(topics.stream().mapToInt(TopicCount::gradedCount).sum(),
                topics.stream().mapToInt(TopicCount::promptCount).sum());
    }
}
