package com.pela.identity.domain;

import java.util.regex.Pattern;

/** Quy tắc username đọc từ system_setting (API-68); áp cho username đã chuẩn hoá bằng {@link Username#normalize}. */
public record UsernameRules(String pattern, int minLength, int maxLength) {

    /** Cột users.username là varchar(30). */
    public static final int COLUMN_LENGTH = 30;

    public UsernameRules {
        maxLength = Math.min(maxLength, COLUMN_LENGTH);
        if (minLength < 1 || minLength > maxLength) {
            throw new IllegalArgumentException("username length range is invalid");
        }
    }

    public boolean accepts(String username) {
        return username.length() >= minLength && username.length() <= maxLength && Pattern.matches(pattern, username);
    }
}
