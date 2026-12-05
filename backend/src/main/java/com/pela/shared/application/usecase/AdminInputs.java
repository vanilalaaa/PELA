package com.pela.shared.application.usecase;

import com.pela.shared.domain.Paging;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.util.List;
import java.util.Map;

/** Lỗi 422 chung cho các danh sách và thao tác Admin. */
public final class AdminInputs {

    private AdminInputs() {
    }

    public static ValidationFailedException invalid(String field, String message) {
        return new ValidationFailedException("VALIDATION_FAILED", message,
                List.of(Map.of("field", field, "message", message)));
    }

    public static void requirePaging(int page, int limit) {
        Paging.invalidField(page, limit).ifPresent(f -> {
            throw invalid(f, "page must be >= 1 and limit in 1.." + Paging.MAX_LIMIT);
        });
    }
}
