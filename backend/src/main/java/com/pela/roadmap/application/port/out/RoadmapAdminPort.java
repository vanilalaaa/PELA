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

    /** Từ curated (chữ thường) đã có ở mỗi trình độ, dạng "A1|mother". */
    Set<String> existingWords(Collection<String> levels);

    /** Tạo Topic draft (order_index null = max + 1 của trình độ), Lesson draft, từ vựng và lesson_vocab. */
    UUID insertTopic(TopicDraft topic);

    List<TopicRow> page(String cefrLevel, String status, String q, int offset, int limit);

    long count(String cefrLevel, String status, String q);

    Optional<TopicRow> find(UUID topicId);

    List<LessonView> lessons(UUID topicId);

    void rename(UUID topicId, String name, Instant at);

    void updateWord(WordEdit edit);

    void touch(UUID topicId, Instant at);

    /** draft → published; false nếu Topic không còn draft. */
    boolean publish(UUID topicId, Instant at);
}
