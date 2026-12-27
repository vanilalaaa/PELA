package com.pela.identity.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** UC-04: xem và sửa thông tin tài khoản của chính người gọi (Profile.Edit, BR-32). */
public interface AccountUseCase {

    AccountView account(UUID userId);

    /** Trường null = không đổi. */
    AccountView updateProfile(UUID userId, String fullName, String username);

    /** API-68: quy tắc sửa hồ sơ áp cho người gọi, để client báo trước và kiểm tại chỗ. Server vẫn kiểm lại khi lưu. */
    ProfileRules profileRules(UUID userId);

    /**
     * @param nameCooldownDays  BR-32; 0 = đổi lúc nào cũng được (Admin)
     * @param deletionGraceDays số ngày giữ dữ liệu trước khi xoá hẳn tài khoản (BR-33)
     */
    record ProfileRules(int nameCooldownDays, int usernameCooldownDays, UsernameRule username, AvatarRule avatar,
            int deletionGraceDays) {
    }

    record UsernameRule(String pattern, int minLength, int maxLength) {
    }

    record AvatarRule(int maxBytes, List<String> contentTypes) {
    }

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
