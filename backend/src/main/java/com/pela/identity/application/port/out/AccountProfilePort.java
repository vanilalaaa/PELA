package com.pela.identity.application.port.out;

import java.time.Instant;
import java.util.UUID;

/** Các cột hồ sơ của bảng users dùng cho UC-04 (đổi tên, username, ảnh đại diện, yêu cầu xoá). */
public interface AccountProfilePort {

    ProfileChangeTimes changeTimes(UUID userId);

    void updateFullName(UUID userId, String fullName, Instant changedAt);

    /** false nếu username đã có người dùng (unique không phân biệt hoa thường). */
    boolean updateUsername(UUID userId, String username, Instant changedAt);

    /** Ghi đường dẫn ảnh mới; trả giá trị cũ (null nếu chưa có). */
    String replaceAvatar(UUID userId, String avatarPath);

    record ProfileChangeTimes(Instant fullNameChangedAt, Instant usernameChangedAt) {
    }
}
