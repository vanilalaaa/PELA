package com.pela.roadmap.application.port.in;

import java.util.List;

/** Bản xem trước khi nhập lộ trình từ CSV (UC-18, BR-34); Admin sửa trực tiếp trên các record này. */
public final class RoadmapDrafts {

    private RoadmapDrafts() {
    }

    /** {@code row}: dòng CSV (null = Admin thêm trong preview). */
    public record WordDraft(Integer row, String word, String partOfSpeech, String ipa, String meaning,
            String exampleSentence, String exampleMeaning, String imageUrl, String audioUrl) {
    }

    public record LessonDraft(int orderIndex, List<WordDraft> words) {
    }

    /** {@code orderIndex} null = xếp sau Topic cuối cùng của trình độ khi lưu. */
    public record TopicDraft(String cefrLevel, String name, Integer orderIndex, List<LessonDraft> lessons) {
    }

    /**
     * {@code severity}: error (chặn lưu) | warning | info. {@code topicIndex}: vị trí Topic trong preview.
     * {@code details}: dữ liệu kèm theo (vd nghĩa đang lưu, cấp của từ có sẵn); null nếu không có.
     */
    public record Issue(Integer row, Integer topicIndex, String column, String code, String message,
            String severity, java.util.Map<String, Object> details) {

        public Issue(Integer row, Integer topicIndex, String column, String code, String message, String severity) {
            this(row, topicIndex, column, code, message, severity, null);
        }

        public boolean blocking() {
            return "error".equals(severity);
        }
    }

    public record Parsed(boolean headerValid, List<TopicDraft> topics, List<Issue> issues) {
    }
}
