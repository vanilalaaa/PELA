package com.pela.social.domain;

import java.util.Optional;

/** UC-26: ghi chú bắt buộc khi lý do "other", tối đa {@link #NOTE_MAX_LENGTH} ký tự (user_report.note varchar(200)). */
public final class ReportPolicy {

    public static final int NOTE_MAX_LENGTH = 200;

    private ReportPolicy() {
    }

    /** @return ghi chú đã cắt khoảng trắng (null nếu trống), hoặc tên trường sai */
    public static Result check(ReportReason reason, String note) {
        String trimmed = note == null || note.isBlank() ? null : note.trim();
        if (trimmed != null && trimmed.codePointCount(0, trimmed.length()) > NOTE_MAX_LENGTH) {
            return new Result(null, Optional.of("note"));
        }
        if (reason.requiresNote() && trimmed == null) {
            return new Result(null, Optional.of("note"));
        }
        return new Result(trimmed, Optional.empty());
    }

    public record Result(String note, Optional<String> invalidField) {
    }
}
