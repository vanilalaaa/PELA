package com.pela.shared.domain.generator;

/** Bốn dạng câu hỏi luyện từ theo luật trong SRS (Challenge.Types, 4.1.14). */
public enum QuestionType {
    MCQ("mcq"),
    FILL_BLANK("fill_blank"),
    SPELLING("spelling"),
    LISTEN_CHOOSE("listen_choose");

    private final String code;

    QuestionType(String code) {
        this.code = code;
    }

    public String code() {
        return code;
    }

    public static QuestionType fromCode(String code) {
        if (code == null) {
            throw new IllegalArgumentException("QuestionType code must not be null");
        }
        return switch (code) {
            case "mcq" -> MCQ;
            case "fill_blank" -> FILL_BLANK;
            case "spelling" -> SPELLING;
            case "listen_choose" -> LISTEN_CHOOSE;
            default -> throw new IllegalArgumentException("Unsupported QuestionType: " + code);
        };
    }
}
