package com.pela.roadmap.application.usecase;

import com.pela.roadmap.application.port.in.RoadmapDrafts.Issue;
import com.pela.roadmap.application.port.in.RoadmapDrafts.Parsed;
import com.pela.roadmap.application.port.in.RoadmapDrafts.TopicDraft;
import com.pela.roadmap.application.port.in.RoadmapImportUseCase;
import com.pela.roadmap.application.port.out.RoadmapAdminPort;
import com.pela.roadmap.application.usecase.RoadmapDraftValidator.Existing;
import com.pela.shared.application.port.out.SettingsPort;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
public class RoadmapImportService implements RoadmapImportUseCase {

    static final String MIN_WORDS = "roadmap.topic_min_words";
    static final String MAX_WORDS = "roadmap.topic_max_words";

    private final RoadmapAdminPort roadmap;
    private final SettingsPort settings;

    public RoadmapImportService(RoadmapAdminPort roadmap, SettingsPort settings) {
        this.roadmap = roadmap;
        this.settings = settings;
    }

    @Override
    public Parsed parseCsv(String csv) {
        Parsed parsed = RoadmapCsvParser.parse(csv);
        if (!parsed.headerValid()) {
            return parsed;
        }
        List<Issue> issues = new ArrayList<>(parsed.issues());
        if (!parsed.topics().isEmpty()) {
            issues.addAll(validate(parsed.topics()));
        }
        return new Parsed(true, parsed.topics(), issues);
    }

    @Override
    public List<Issue> validate(List<TopicDraft> topics) {
        Set<String> levels = topics == null ? Set.of() : topics.stream().map(TopicDraft::cefrLevel)
                .filter(Objects::nonNull).map(l -> l.toUpperCase(Locale.ROOT)).collect(Collectors.toSet());
        Set<String> wordKeys = topics == null ? Set.of() : topics.stream()
                .flatMap(t -> t.lessons() == null ? java.util.stream.Stream.empty() : t.lessons().stream())
                .flatMap(l -> l.words() == null ? java.util.stream.Stream.empty() : l.words().stream())
                .filter(w -> w.word() != null).map(w -> RoadmapDraftValidator.wordKey(w.word(), w.partOfSpeech()))
                .collect(Collectors.toSet());
        Existing existing = levels.isEmpty() ? new Existing(Set.of(), Set.of(), java.util.Map.of())
                : new Existing(roadmap.existingTopicKeys(levels), roadmap.usedTopicOrders(levels),
                        roadmap.existingWords(wordKeys));
        return RoadmapDraftValidator.validate(topics, settings.requiredInt(MIN_WORDS),
                settings.requiredInt(MAX_WORDS), existing);
    }

    @Override
    public List<UUID> saveDrafts(List<TopicDraft> topics) {
        return topics.stream().map(t -> roadmap.insertTopic(normalized(t))).toList();
    }

    private static TopicDraft normalized(TopicDraft t) {
        return new TopicDraft(t.cefrLevel().toUpperCase(Locale.ROOT), t.name().strip(), t.orderIndex(), t.lessons());
    }
}
