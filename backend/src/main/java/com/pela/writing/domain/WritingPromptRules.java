package com.pela.writing.domain;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Set;

/**
 * Luật kiểm một đề Writing (UC-19, BR-34), giống hệt {@code packages/domain/src/writingImport.ts}; test vector chung
 * {@code packages/fixtures/writing-import-cases.json}. Mã lỗi là khoá để giao diện tra chữ hiển thị.
 */
public final class WritingPromptRules {

    /** Giới hạn số từ (CHECK trong DB, không có setting). */
    public static final int MIN_WORDS = 20;
    public static final int MAX_WORDS = 300;
    public static final Set<String> CEFR_LEVELS = Set.of("A1", "A2", "B1", "B2", "C1", "C2");
    public static final Set<String> QUESTION_TYPES = Set.of("paragraph", "email", "essay");

    private WritingPromptRules() {
    }

    /** {@code minWords}/{@code maxWords} null = không phải số nguyên. */
    public record Draft(String text, String scoringNote, Integer minWords, Integer maxWords, String topic,
            String cefrLevel, String questionType) {
    }

    public record Issue(String field, String code) {
    }

    /**
     * Lỗi theo thứ tự ổn định: đề, ghi chú chấm, khoảng số từ, topic, cấp độ, loại bài. {@code topics} rỗng = chưa
     * biết danh sách (không kiểm TOPIC_UNKNOWN).
     */
    public static List<Issue> validate(Draft d, Collection<String> topics) {
        List<Issue> out = new ArrayList<>();
        if (blank(d.text())) {
            out.add(new Issue("text", "TEXT_REQUIRED"));
        }
        if (blank(d.scoringNote())) {
            out.add(new Issue("scoringNote", "SCORING_NOTE_REQUIRED"));
        }
        if (d.minWords() == null || d.minWords() < MIN_WORDS) {
            out.add(new Issue("minWords", "MIN_WORDS_TOO_LOW"));
        }
        if (d.maxWords() == null || d.maxWords() > MAX_WORDS) {
            out.add(new Issue("maxWords", "MAX_WORDS_TOO_HIGH"));
        }
        if (d.minWords() != null && d.maxWords() != null && d.minWords() >= d.maxWords()) {
            out.add(new Issue("wordRange", "WORD_RANGE_INVERTED"));
        }
        String topic = d.topic() == null ? "" : d.topic().strip();
        if (topic.isEmpty()) {
            out.add(new Issue("topic", "TOPIC_REQUIRED"));
        } else if (!topics.isEmpty() && !topics.contains(topic)) {
            out.add(new Issue("topic", "TOPIC_UNKNOWN"));
        }
        if (d.cefrLevel() == null || !CEFR_LEVELS.contains(d.cefrLevel().strip())) {
            out.add(new Issue("cefrLevel", "CEFR_INVALID"));
        }
        if (d.questionType() == null || !QUESTION_TYPES.contains(d.questionType().strip())) {
            out.add(new Issue("questionType", "QUESTION_TYPE_INVALID"));
        }
        return out;
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }
}
