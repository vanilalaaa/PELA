package com.pela.srs.application.usecase;

import com.pela.roadmap.application.port.in.VocabularyCatalogUseCase;
import com.pela.srs.application.port.in.GraduateTopicVocabularyUseCase;
import com.pela.srs.application.port.out.ReviewCardPort;
import com.pela.srs.application.port.out.ReviewCardPort.GraduationCounts;
import com.pela.srs.domain.Sm2Parameters;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class GraduateTopicVocabularyService implements GraduateTopicVocabularyUseCase {

    private final ReviewCardPort cards;
    private final VocabularyCatalogUseCase vocabulary;
    private final LearnerClock clock;
    private final Sm2Settings settings;

    public GraduateTopicVocabularyService(ReviewCardPort cards, VocabularyCatalogUseCase vocabulary,
            LearnerClock clock, Sm2Settings settings) {
        this.cards = cards;
        this.vocabulary = vocabulary;
        this.clock = clock;
        this.settings = settings;
    }

    @Override
    public GraduationResult graduate(UUID userId, UUID topicId) {
        List<UUID> vocabIds = vocabulary.topicVocabularyIds(topicId);
        if (vocabIds.isEmpty()) {
            return new GraduationResult(0, 0, 0);
        }
        Sm2Parameters p = settings.current();
        GraduationCounts counts = cards.graduate(userId, vocabIds, clock.today(userId), p.defaultEf(),
                p.weakGraduationEf(), p.weakErrorCount());
        return new GraduationResult(counts.added(), counts.weak(), counts.alreadyInPool());
    }
}
