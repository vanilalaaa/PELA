package com.pela.identity.domain;

import java.util.Arrays;
import java.util.Optional;

/** ADR 0013: mục đích của một lần xác thực lại; token chỉ dùng được cho đúng mục đích đã xin. */
public enum ReauthPurpose {
    DELETE_ACCOUNT("delete_account"),
    CHANGE_EMAIL("change_email"),
    CHANGE_PASSWORD("change_password");

    private final String code;

    ReauthPurpose(String code) {
        this.code = code;
    }

    public String code() {
        return code;
    }

    /** Tài khoản chưa có mật khẩu (chỉ Google) chỉ được xác thực lại để xoá tài khoản (R1.0). */
    public boolean allowedWithoutPassword() {
        return this == DELETE_ACCOUNT;
    }

    public static Optional<ReauthPurpose> fromCode(String code) {
        return Arrays.stream(values()).filter(p -> p.code.equals(code)).findFirst();
    }
}
