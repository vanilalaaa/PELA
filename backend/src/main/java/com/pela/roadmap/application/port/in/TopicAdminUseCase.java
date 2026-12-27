package com.pela.roadmap.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * UC-18: Topic ở màn Lộ trình của Admin. Topic đã phát hành chỉ sửa được nội dung từ (nghĩa, ví dụ, IPA, từ loại,
 * ảnh, audio); không đổi tên Topic, chữ của từ, không xoá từ hay đổi thứ tự Lesson (A1). Nhật ký do module admin ghi.
 */
public interface TopicAdminUseCase {

    record TopicFilter(String cefrLevel, String status, String q, int page, int limit) {
    }

    record TopicRow(UUID topicId, String cefrLevel, String name, int orderIndex, String status, int lessonCount,
            int wordCount, Instant createdAt, Instant updatedAt) {
    }

    record TopicPage(List<TopicRow> items, int page, int limit, long total) {
    }

    record WordView(UUID vocabId, String word, String partOfSpeech, String ipa, String meaning,
            String exampleSentence, String exampleMeaning, String imageUrl, String audioUrl) {
    }

    record LessonView(UUID lessonId, int orderIndex, String status, List<WordView> words) {
    }

    record TopicDetail(TopicRow topic, List<LessonView> lessons) {
    }

    /** Trường null = giữ nguyên; {@code word} và {@code name} chỉ sửa được khi Topic còn draft. */
    record WordEdit(UUID vocabId, String word, String partOfSpeech, String ipa, String meaning,
            String exampleSentence, String exampleMeaning, String imageUrl, String audioUrl) {
    }

    record TopicEdit(String name, List<WordEdit> words) {
    }

    /** id → tên Topic (nhãn đối tượng ở nhật ký, API-70); id không còn thì không có khoá. */
    java.util.Map<UUID, String> names(java.util.Collection<UUID> topicIds);

    TopicPage list(TopicFilter filter);

    TopicDetail detail(UUID topicId);

    TopicDetail update(UUID topicId, TopicEdit edit, Instant at);

    /** draft → published cho Topic và các Lesson; trả chi tiết sau khi phát hành. */
    TopicDetail publish(UUID topicId, Instant at);

    /**
     * K24: xoá hẳn Topic nháp (Lesson, lesson_vocab, và từ chỉ Topic này dùng). Đã phát hành → 409
     * TOPIC_PUBLISHED; không có → 404. Trả Topic trước khi xoá (để ghi nhật ký).
     */
    TopicDetail deleteDraft(UUID topicId);
}
