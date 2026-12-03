package com.pela.srs.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.pela.roadmap.application.port.in.VocabularyCatalogUseCase;
import com.pela.srs.application.port.in.GraduateTopicVocabularyUseCase.GraduationResult;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class GraduateAndPromoteServiceTest {

    private static final UUID USER = UUID.randomUUID();
    private static final Instant LATE_EVENING_VN = Instant.parse("2026-12-01T17:30:00Z");

    private final SrsFakes.InMemoryCards cards = new SrsFakes.InMemoryCards();
    private final LearnerClock clock = SrsFakes.clock(USER, "Asia/Ho_Chi_Minh", LATE_EVENING_VN);

    @Test
    void graduationUsesTopicWordsAndSettingsEf() {
        UUID topic = UUID.randomUUID();
        List<UUID> words = List.of(UUID.randomUUID(), UUID.randomUUID());
        VocabularyCatalogUseCase vocabulary = mock(VocabularyCatalogUseCase.class);
        when(vocabulary.topicVocabularyIds(topic)).thenReturn(words);

        GraduationResult result = new GraduateTopicVocabularyService(cards, vocabulary, clock, SrsFakes.settings())
                .graduate(USER, topic);

        assertThat(result).isEqualTo(new GraduationResult(2, 1, 0));
        assertThat(cards.lastGraduate).containsExactly(words, LocalDate.of(2026, 12, 2), 2.5, 2.18, 2);
    }

    @Test
    void graduationOfEmptyTopicDoesNothing() {
        VocabularyCatalogUseCase vocabulary = mock(VocabularyCatalogUseCase.class);
        when(vocabulary.topicVocabularyIds(any())).thenReturn(List.of());
        assertThat(new GraduateTopicVocabularyService(cards, vocabulary, clock, SrsFakes.settings())
                .graduate(USER, UUID.randomUUID())).isEqualTo(new GraduationResult(0, 0, 0));
        assertThat(cards.lastGraduate).isNull();
    }

    @Test
    void misusedWordIsDueTodayInLearnerZone() {
        UUID vocab = UUID.randomUUID();
        new PromoteMisusedWordsService(cards, clock, SrsFakes.settings()).promote(USER, vocab);

        assertThat(cards.lastWritingVocab).isEqualTo(vocab);
        assertThat(cards.lastWritingDate).isEqualTo(LocalDate.of(2026, 12, 2));
        assertThat(cards.lastWritingEf).isEqualTo(2.5);
    }

    private static UUID any() {
        return org.mockito.ArgumentMatchers.any();
    }
}
