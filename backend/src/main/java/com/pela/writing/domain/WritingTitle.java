package com.pela.writing.domain;

/** API-56: tên hiển thị của bài viết tự do và đoạn trích trong lịch sử. */
public final class WritingTitle {

    /** Theo cột writing_submission.title, excerpt. */
    public static final int MAX_LENGTH = 100;
    public static final int EXCERPT_LENGTH = 140;
    private static final int FALLBACK_WORDS = 8;

    private WritingTitle() {
    }

    /** Gộp khoảng trắng; rỗng thì null (chưa đặt). */
    public static String normalize(String raw) {
        String title = raw == null ? "" : collapse(raw);
        return title.isEmpty() ? null : title;
    }

    public static boolean isTooLong(String title) {
        return title != null && title.codePointCount(0, title.length()) > MAX_LENGTH;
    }

    /** Tiêu đề đã đặt, không có thì 8 từ đầu của bài; bài rỗng thì null. */
    public static String display(String title, String text) {
        if (title != null) {
            return title;
        }
        String[] words = collapse(text).split(" ");
        String fallback = String.join(" ", java.util.Arrays.copyOf(words, Math.min(words.length, FALLBACK_WORDS)));
        return normalize(cut(fallback, MAX_LENGTH));
    }

    public static String excerpt(String text) {
        return cut(collapse(text), EXCERPT_LENGTH);
    }

    private static String collapse(String text) {
        return text.replaceAll("\\s+", " ").strip();
    }

    /** Cắt theo ký tự Unicode để không làm hỏng emoji. */
    private static String cut(String text, int max) {
        return text.codePointCount(0, text.length()) <= max ? text : text.substring(0, text.offsetByCodePoints(0, max));
    }
}
