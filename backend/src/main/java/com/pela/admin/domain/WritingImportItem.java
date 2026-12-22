package com.pela.admin.domain;

import java.util.List;
import java.util.Objects;

/**
 * Một thẻ đề trong bản xem trước nhập tệp Writing (UC-19, API-35). {@code noteSource}: file | ai. {@code duplicates}
 * là đề đang dùng trong kho có similarity ≥ import.duplicate_similarity (chỉ cảnh báo, Admin quyết).
 */
public record WritingImportItem(String text, String scoringNote, String noteSource, Integer minWords, Integer maxWords,
        String topic, String cefrLevel, String questionType, List<Duplicate> duplicates) {

    public static final String NOTE_FROM_FILE = "file";
    public static final String NOTE_BY_AI = "ai";

    public WritingImportItem {
        duplicates = duplicates == null ? List.of() : List.copyOf(duplicates);
    }

    /** Đề đang dùng trùng với thẻ này. */
    public record Duplicate(java.util.UUID itemId, double similarity) {
    }

    /**
     * Lỗi hoặc cảnh báo của bản xem trước. {@code itemIndex} null = cả tệp. Mã lỗi theo thẻ giống writingImport
     * (WritingPromptRules); thêm DUPLICATE_IN_FILE, PROMPT_TEXT_EMPTY, TOO_MANY_PROMPTS, DUPLICATE_CHECK_UNAVAILABLE.
     */
    public record Issue(Integer itemIndex, String field, String code, String message) {
    }

    public WritingImportItem withDuplicates(List<Duplicate> found) {
        return new WritingImportItem(text, scoringNote, noteSource, minWords, maxWords, topic, cefrLevel, questionType,
                found);
    }

    /** Cùng nội dung Admin sửa được (bỏ qua duplicates). */
    public boolean sameContent(WritingImportItem other) {
        return other != null && Objects.equals(strip(text), strip(other.text))
                && Objects.equals(strip(scoringNote), strip(other.scoringNote))
                && Objects.equals(noteSource, other.noteSource) && Objects.equals(minWords, other.minWords)
                && Objects.equals(maxWords, other.maxWords) && Objects.equals(strip(topic), strip(other.topic))
                && Objects.equals(strip(cefrLevel), strip(other.cefrLevel))
                && Objects.equals(strip(questionType), strip(other.questionType));
    }

    /** Thẻ đã khác mọi kết quả trích gốc (API-35 {@code edited}). */
    public boolean editedFrom(List<WritingImportItem> originals) {
        return originals.stream().noneMatch(this::sameContent);
    }

    private static String strip(String s) {
        return s == null ? null : s.strip();
    }
}
