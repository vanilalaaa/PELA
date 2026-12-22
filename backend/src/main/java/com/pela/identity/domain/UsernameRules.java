package com.pela.identity.domain;

import java.util.regex.Pattern;

/**
 * Quy tắc username đọc từ system_setting (API-68); áp cho username đã chuẩn hoá bằng {@link Username#normalize}. Tạo
 * bằng {@link #of}: giá trị sai (regex không biên dịch được, khoảng độ dài ngược) ném IllegalArgumentException.
 */
public final class UsernameRules {

    /** Cột users.username là varchar(30). */
    public static final int COLUMN_LENGTH = 30;

    /** Dùng khi cấu hình trong system_setting sai; trùng giá trị khởi tạo của các setting đó. */
    public static final UsernameRules DEFAULT = of("^[a-z0-9._]+$", 3, COLUMN_LENGTH);

    private final Pattern pattern;
    private final int minLength;
    private final int maxLength;

    private UsernameRules(Pattern pattern, int minLength, int maxLength) {
        this.pattern = pattern;
        this.minLength = minLength;
        this.maxLength = maxLength;
    }

    /** PatternSyntaxException là một IllegalArgumentException. */
    public static UsernameRules of(String pattern, int minLength, int maxLength) {
        int max = Math.min(maxLength, COLUMN_LENGTH);
        if (minLength < 1 || minLength > max) {
            throw new IllegalArgumentException("username length range is invalid");
        }
        return new UsernameRules(Pattern.compile(pattern), minLength, max);
    }

    public String pattern() {
        return pattern.pattern();
    }

    public int minLength() {
        return minLength;
    }

    public int maxLength() {
        return maxLength;
    }

    public boolean accepts(String username) {
        return username.length() >= minLength && username.length() <= maxLength && pattern.matcher(username).matches();
    }
}
