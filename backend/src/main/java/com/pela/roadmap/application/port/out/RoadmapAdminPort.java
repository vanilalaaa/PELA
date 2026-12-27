package com.pela.roadmap.application.port.out;

import com.pela.roadmap.application.port.in.RoadmapDrafts.TopicDraft;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.LessonView;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.TopicRow;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.WordEdit;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/** topic, lesson, vocabulary, lesson_vocab cho Admin. */
public interface RoadmapAdminPort {

    /** Tên Topic (chữ thường) đã có ở mỗi trình độ trong {@code levels}, dạng "A1|family". */
    Set<String> existingTopicKeys(Collection<String> levels);

    /** order_index đã dùng, dạng "A1|3". */
    Set<String> usedTopicOrders(Collection<String> levels);

    /**
     * K23: từ curated đã có (mọi cấp) khớp các khoá {@code lower(trim(word)) + "|" + lower(trim(part_of_speech))};
     * khoá → (cấp, nghĩa). Theo index uq_vocab_curated.
     */
    java.util.Map<String, ExistingWord> existingWords(Collection<String> keys);

    record ExistingWord(String cefrLevel, String meaning) {
    }

    /** Tạo Topic draft (order_index null = max + 1 của trình độ), Lesson draft, từ vựng và lesson_vocab. */
    UUID insertTopic(TopicDraft topic);

    List<TopicRow> page(String cefrLevel, String status, String q, int offset, int limit);

    long count(String cefrLevel, String status, String q);

    /** id → tên Topic (nhãn đối tượng ở nhật ký, API-70); id không còn thì không có khoá. */
    java.util.Map<UUID, String> names(java.util.Collection<UUID> topicIds);

    Optional<TopicRow> find(UUID topicId);

    List<LessonView> lessons(UUID topicId);

    void rename(UUID topicId, String name, Instant at);

    void updateWord(WordEdit edit);

    void touch(UUID topicId, Instant at);

    /** K23: từ có nằm trong Topic khác ngoài {@code topicId} không (từ dùng chung). */
    boolean usedByOtherTopics(UUID vocabId, UUID topicId);

    /** K24: xoá Topic nháp và từ không còn ai dùng; false nếu Topic không còn là draft. */
    boolean deleteDraft(UUID topicId);

    /** draft → published; false nếu Topic không còn draft. */
    boolean publish(UUID topicId, Instant at);
}
