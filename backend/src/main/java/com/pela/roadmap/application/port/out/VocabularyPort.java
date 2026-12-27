package com.pela.roadmap.application.port.out;

import com.pela.roadmap.application.port.in.VocabularyCatalogUseCase.CatalogEntry;
import com.pela.roadmap.application.port.in.VocabularyCatalogUseCase.WordDetail;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Bảng vocabulary. */
public interface VocabularyPort {

    Map<String, CatalogEntry> findCurated(Collection<String> lowercaseWords);

    UUID insertPrivateWordIfAbsent(UUID ownerId, String word, String meaningVi, String exampleSentence, String cefrLevel);

    List<UUID> topicVocabularyIds(UUID topicId);

    /** Từ (không trùng) của mọi Lesson đã phát hành thuộc Topic đã phát hành của cấp. */
    List<UUID> publishedLevelVocabIds(String cefrLevel);

    List<UUID> learnedLessonVocabIds(UUID userId);

    List<com.pela.shared.domain.generator.VocabEntry> entries(Collection<UUID> vocabIds);

    /** Chỉ kho chung và từ riêng của {@code userId}. */
    List<com.pela.shared.domain.generator.VocabEntry> entriesVisibleTo(UUID userId, Collection<UUID> vocabIds);

    /** Chỉ kho chung và từ riêng của {@code userId}. */
    List<WordDetail> wordDetails(UUID userId, Collection<UUID> vocabIds);

    List<com.pela.shared.domain.generator.VocabEntry> publishedLevelVocabulary(String cefrLevel);

    /** Từ của Lesson, sắp theo vocab_id. */
    Map<UUID, List<com.pela.roadmap.domain.LessonWord>> lessonWords(Collection<UUID> lessonIds);

    /** Từ của mọi Lesson đã phát hành của Topic, sắp theo vocab_id (nhiễu cùng chủ đề và đề Final Test). */
    List<com.pela.shared.domain.generator.VocabEntry> topicVocabulary(UUID topicId);
}
