package com.pela.identity.domain;

import java.util.Arrays;
import java.util.Optional;

/** ADR 0013: mục đích của một lần xác thực lại; token chỉ dùng được cho đúng mục đích đã xin. */
public enum ReauthPurpose {
    DELETE_ACCOUNT("delete_account", "Xoá tài khoản"),
    CHANGE_EMAIL("change_email", "Đổi email"),
    CHANGE_PASSWORD("change_password", "Đổi mật khẩu");

    private final String code;
    private final String label;

    ReauthPurpose(String code, String label) {
        this.code = code;
        this.label = label;
    }

    public String code() {
        return code;
    }

    /** Tên thao tác ghi trong email OTP. */
    public String label() {
        return label;
    }

    /** Tài khoản chưa có mật khẩu (chỉ Google) chỉ được xác thực lại để xoá tài khoản (R1.0). */
    public boolean allowedWithoutPassword() {
        return this == DELETE_ACCOUNT;
    }

    public static Optional<ReauthPurpose> fromCode(String code) {
        return Arrays.stream(values()).filter(p -> p.code.equals(code)).findFirst();
    }
}
