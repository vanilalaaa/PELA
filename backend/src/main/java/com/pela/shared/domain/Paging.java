package com.pela.shared.domain;

import java.util.Optional;

/** Kiểm page/limit cho danh sách có phân trang. @return tên trường sai */
public final class Paging {

    public static final int MAX_LIMIT = 100;

    private Paging() {
    }

    public static Optional<String> invalidField(int page, int limit) {
        if (page < 1) {
            return Optional.of("page");
        }
        if (limit < 1 || limit > MAX_LIMIT) {
            return Optional.of("limit");
        }
        return Optional.empty();
    }

    public static int offset(int page, int limit) {
        return (page - 1) * limit;
    }
}
