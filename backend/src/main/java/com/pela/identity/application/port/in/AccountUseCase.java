package com.pela.identity.application.port.in;

import java.time.Instant;
import java.util.UUID;

/** UC-04: xem và sửa thông tin tài khoản của chính người gọi (Profile.Edit, BR-32). */
public interface AccountUseCase {

    AccountView account(UUID userId);

    /** Trường null = không đổi. */
    AccountView updateProfile(UUID userId, String fullName, String username);

    /** Profile.Edit.Avatar: JPG/PNG, tối đa profile.avatar_max_bytes, tự thu nhỏ. */
    AccountView uploadAvatar(UUID userId, byte[] content);

    /**
     * {@code avatarUrl}: URL ký tạm (bucket riêng tư) hoặc null. {@code fullNameChangeableAt},
     * {@code usernameChangeableAt}: null = đổi được ngay. {@code hasPassword}: false = chỉ đăng nhập Google (ADR 0013).
     */
    record AccountView(UUID userId, String email, String fullName, String username, String avatarUrl,
            String status, String cefrLevel, String timezone, Instant fullNameChangeableAt,
            Instant usernameChangeableAt, boolean hasPassword) {
    }
}
