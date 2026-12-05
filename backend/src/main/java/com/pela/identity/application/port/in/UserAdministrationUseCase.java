package com.pela.identity.application.port.in;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * UC-16, UC-17: tìm, xem, khoá, mở khoá, xoá tài khoản learner; danh bạ Admin. Thao tác lên tài khoản Admin bị từ chối
 * (403 TARGET_IS_ADMIN, UC-16 E1, UC-17 E1). Ghi nhật ký (BR-35) do module admin làm trong cùng transaction.
 */
public interface UserAdministrationUseCase {

    UserPage searchLearners(UserQuery query);

    /** Mọi vai trò, mọi trạng thái. */
    Optional<UserRow> find(UUID userId);

    /** UC-17: danh bạ Admin, lọc theo tên/email không dấu (null = tất cả). */
    List<UserRow> admins(String query);

    /** @param until null = khoá vĩnh viễn */
    List<StatusChange> suspend(List<UUID> userIds, Instant until, String reason);

    List<StatusChange> unsuspend(List<UUID> userIds);

    /** BR-33: ẩn và đăng xuất ngay, xoá hẳn sau account.deletion_grace_days ngày. */
    StatusChange deleteByAdmin(UUID userId);

    LearnerCounts learnerCounts(Instant from, Instant to, ZoneId zone);

    record UserQuery(String q, String status, String cefrLevel, Instant registeredFrom, Instant registeredTo,
            int page, int limit) {
    }

    record UserRow(UUID userId, String fullName, String email, String username, String avatarUrl, String role,
            String status, String cefrLevel, Instant createdAt, Instant suspendedUntil, String suspendReason,
            Instant deletionRequestedAt) {
    }

    record UserPage(List<UserRow> items, int page, int limit, long total) {
    }

    record StatusChange(UUID userId, String before, String after, Instant suspendedUntil, String reason,
            Instant deletionScheduledAt) {
    }

    /** {@code newPerDay}: theo ngày ở {@code zone}; {@code byLevel}: learner đang hoạt động theo cấp (null = chưa xếp). */
    record LearnerCounts(long totalLearners, long newLearners, Map<LocalDate, Long> newPerDay,
            Map<String, Long> byLevel) {
    }
}
