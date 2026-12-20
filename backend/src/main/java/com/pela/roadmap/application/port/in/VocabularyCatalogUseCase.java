package com.pela.roadmap.application.port.in;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Kho từ vựng (bảng vocabulary) cho các module khác. */
public interface VocabularyCatalogUseCase {

    /** Từ (chữ thường) → mục trong kho chung (source = curated). Từ không có trong kho thì không có trong map. */
    Map<String, CatalogEntry> findCurated(Collection<String> words);

    /**
     * BR-30: thêm từ riêng của learner (source = writing, chỉ learner đó thấy). Idempotent theo (learner, từ);
     * trả vocab_id.
     */
    UUID addPrivateWord(UUID ownerId, String word, String meaningVi, String exampleSentence, String cefrLevel);

    /** BR-20: vocab_id của mọi từ thuộc các Lesson của Topic (lesson_vocab), không trùng. */
    List<UUID> topicVocabularyIds(UUID topicId);

    /** K9: từ của các Lesson learner đã hoàn thành (theo vocab_id). */
    List<UUID> learnedLessonVocabIds(UUID userId);

    /**
     * Từ vựng của mọi Topic và Lesson đã phát hành ở {@code cefrLevel}, không trùng, sắp theo vocab_id (thứ tự ổn
     * định để bộ sinh câu theo seed cho cùng kết quả). Dùng cho Placement và Level-Up (AS-12).
     */
    List<com.pela.shared.domain.generator.VocabEntry> levelVocabulary(String cefrLevel);

    /** Dữ liệu sinh câu của các từ (kho chung hoặc từ riêng), theo vocab_id; id không có thì bỏ qua. */
    List<com.pela.shared.domain.generator.VocabEntry> entries(Collection<UUID> vocabIds);

    /** Như {@link #entries} nhưng chỉ kho chung và từ riêng của chính learner (BR-30, SEC-4). */
    List<com.pela.shared.domain.generator.VocabEntry> entriesVisibleTo(UUID userId, Collection<UUID> vocabIds);

    /** Thông tin giải thích của các từ {@code userId} được xem (kho chung và từ riêng); id không có thì bỏ qua. */
    List<WordDetail> wordDetails(UUID userId, Collection<UUID> vocabIds);

    record WordDetail(UUID vocabId, String ipa, String partOfSpeech, String exampleSentence, String exampleMeaning) {
    }

    /** @param cefrLevel A1–C2 hoặc null */
    record CatalogEntry(UUID vocabId, String cefrLevel) {
    }
}
