package com.pela.identity.domain;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Username duy nhất (Friend.Search.Query): 3–30 ký tự chữ thường a–z, số, dấu chấm hoặc gạch dưới.
 * Lưu dạng chữ thường để so trùng không phân biệt hoa thường.
 */
public final class Username {

    public static final int MIN_LENGTH = 3;
    public static final int MAX_LENGTH = 30;
    private static final Pattern ALLOWED = Pattern.compile("[a-z0-9._]{" + MIN_LENGTH + "," + MAX_LENGTH + "}");

    private Username() {
    }

    public static String normalize(String raw) {
        return raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
    }

    public static boolean isValid(String normalized) {
        return ALLOWED.matcher(normalized).matches();
    }
}
