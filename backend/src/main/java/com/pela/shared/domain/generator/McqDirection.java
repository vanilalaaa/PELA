package com.pela.shared.domain.generator;

/** Chiều câu hỏi trắc nghiệm từ vựng (từ sang nghĩa hoặc nghĩa sang từ). */
public enum McqDirection {
    WORD_TO_MEANING("word_to_meaning"),
    MEANING_TO_WORD("meaning_to_word");

    private final String code;

    McqDirection(String code) {
        this.code = code;
    }

    public String code() {
        return code;
    }

    public static McqDirection fromCode(String code) {
        if (code == null) {
            return null;
        }
        return switch (code) {
            case "word_to_meaning" -> WORD_TO_MEANING;
            case "meaning_to_word" -> MEANING_TO_WORD;
            default -> throw new IllegalArgumentException("Unsupported McqDirection: " + code);
        };
    }
}
