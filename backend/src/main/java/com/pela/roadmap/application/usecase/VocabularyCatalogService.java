package com.pela.roadmap.application.usecase;

import com.pela.roadmap.application.port.in.VocabularyCatalogUseCase;
import com.pela.roadmap.application.port.out.VocabularyPort;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
public class VocabularyCatalogService implements VocabularyCatalogUseCase {

    private final VocabularyPort vocabulary;

    public VocabularyCatalogService(VocabularyPort vocabulary) {
        this.vocabulary = vocabulary;
    }

    @Override
    public Map<String, CatalogEntry> findCurated(Collection<String> words) {
        Set<String> lowercase = words.stream()
                .filter(w -> w != null && !w.isBlank())
                .map(w -> w.trim().toLowerCase(Locale.ROOT))
                .collect(Collectors.toSet());
        return lowercase.isEmpty() ? Map.of() : vocabulary.findCurated(lowercase);
    }

    @Override
    public UUID addPrivateWord(UUID ownerId, String word, String meaningVi, String exampleSentence, String cefrLevel) {
        if (word == null || word.isBlank() || meaningVi == null || meaningVi.isBlank()) {
            throw new IllegalArgumentException("Word and meaning are required");
        }
        return vocabulary.insertPrivateWordIfAbsent(ownerId, word.trim(), meaningVi.trim(), exampleSentence, cefrLevel);
    }

    @Override
    public List<UUID> topicVocabularyIds(UUID topicId) {
        return vocabulary.topicVocabularyIds(topicId);
    }

    @Override
    public List<UUID> learnedLessonVocabIds(UUID userId) {
        return vocabulary.learnedLessonVocabIds(userId);
    }

    @Override
    public List<com.pela.shared.domain.generator.VocabEntry> levelVocabulary(String cefrLevel) {
        return vocabulary.publishedLevelVocabulary(cefrLevel);
    }

    @Override
    public List<com.pela.shared.domain.generator.VocabEntry> entries(java.util.Collection<UUID> vocabIds) {
        return vocabulary.entries(vocabIds);
    }

    @Override
    public List<com.pela.shared.domain.generator.VocabEntry> entriesVisibleTo(UUID userId, Collection<UUID> vocabIds) {
        return vocabulary.entriesVisibleTo(userId, vocabIds);
    }

    @Override
    public List<WordDetail> wordDetails(UUID userId, Collection<UUID> vocabIds) {
        return vocabulary.wordDetails(userId, vocabIds);
    }
}
