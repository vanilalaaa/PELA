package com.pela.writing.application.usecase;

import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.writing.domain.WritingTitle;
import java.util.List;
import java.util.Map;

/** Tiêu đề client gửi (API-56): không gửi = giữ tiêu đề đang có, chuỗi rỗng = bỏ tiêu đề, đề có sẵn/AI thì bỏ qua. */
final class TitleInput {

    private TitleInput() {
    }

    static String resolve(String promptSource, String raw, String current) {
        if (!"freeform".equals(promptSource)) {
            return null;
        }
        if (raw == null) {
            return current;
        }
        String title = WritingTitle.normalize(raw);
        if (WritingTitle.isTooLong(title)) {
            throw new ValidationFailedException("VALIDATION_FAILED",
                    "title must be at most " + WritingTitle.MAX_LENGTH + " characters",
                    List.of(Map.of("field", "title", "message", "too long")));
        }
        return title;
    }
}
