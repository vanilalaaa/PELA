package com.pela.identity.domain;

import java.util.Locale;

/** Username duy nhất (Friend.Search.Query), lưu dạng chữ thường để so trùng không phân biệt hoa thường. */
public final class Username {

    private Username() {
    }

    public static String normalize(String raw) {
        return raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
    }
}
