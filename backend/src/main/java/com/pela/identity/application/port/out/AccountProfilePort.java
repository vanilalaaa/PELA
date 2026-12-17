package com.pela.identity.application.port.out;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Các cột hồ sơ của bảng users dùng cho UC-04 (đổi tên, username, ảnh đại diện, yêu cầu xoá). */
public interface AccountProfilePort {

    ProfileChangeTimes changeTimes(UUID userId);

    void updateFullName(UUID userId, String fullName, Instant changedAt);

    /** false nếu username đã có người dùng (unique không phân biệt hoa thường). */
    boolean updateUsername(UUID userId, String username, Instant changedAt);

    void setCefrLevel(UUID userId, String cefrLevel);

    /** Ghi đường dẫn ảnh mới; trả giá trị cũ (null nếu chưa có). */
    String replaceAvatar(UUID userId, String avatarPath);

    /**
     * BR-33: chuyển sang pending_deletion (chỉ từ active / unverified). false nếu tài khoản không ở trạng thái đó
     * (đã chờ xoá, bị khoá…).
     */
    boolean markPendingDeletion(UUID userId, Instant requestedAt);

    /** Tài khoản chờ xoá có deletion_requested_at <= cutoff, cũ nhất trước. */
    List<DeletionDue> findDeletionDue(Instant cutoff, int limit);

    /** Xoá dòng users (dữ liệu học xoá theo ON DELETE CASCADE). Dùng khi auth.users đã không còn. */
    void deleteProfile(UUID userId);

    record DeletionDue(UUID userId, String avatarPath) {
    }

    record ProfileChangeTimes(Instant fullNameChangedAt, Instant usernameChangedAt) {
    }

    /** Có identity provider {@code email} trong auth.identities của Supabase (false = chỉ Google, ADR 0013). */
    boolean hasPasswordIdentity(UUID userId);
}
