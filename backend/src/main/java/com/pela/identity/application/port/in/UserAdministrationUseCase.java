package com.pela.identity.application.port.in;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * UC-16, UC-17: tìm, xem, khoá, mở khoá, xoá tài khoản learner; danh bạ Admin. Ghi nhật ký (BR-35) do module admin
 * làm trong cùng transaction.
 */
public interface UserAdministrationUseCase {

    /** Cột sắp xếp được phép (C1b). */
    List<String> SORT_FIELDS = List.of("fullName", "email", "createdAt", "cefrLevel", "status");

    UserPage searchLearners(UserQuery query);

    /** Số learner theo trạng thái active / suspended / pending_deletion (C2, không theo bộ lọc). */
    Map<String, Long> learnerStatusCounts();

    /** Mọi vai trò, mọi trạng thái. */
    Optional<UserRow> find(UUID userId);

    /** UC-17: danh bạ Admin, lọc theo tên/email không dấu (null = tất cả). */
    List<UserRow> admins(String query);

    /**
     * Xử lý từng id (C10). Đúng một id thì ném lỗi thay vì skipped: 404 USER_NOT_FOUND, 403 TARGET_IS_ADMIN,
     * 409 ACCOUNT_ALREADY_SUSPENDED (C16), 409 ACCOUNT_PENDING_DELETION. Gửi email báo khoá (C11).
     * @param until null = khoá vĩnh viễn
     */
    BulkResult suspend(List<UUID> userIds, Instant until, String reason);

    BulkResult unsuspend(List<UUID> userIds);

    /**
     * Khoá từ báo cáo (ADR 0012): người đang bị khoá thì giữ thời hạn dài hơn (vĩnh viễn thắng), không lỗi.
     * Chờ xoá → 409 ACCOUNT_PENDING_DELETION. @param until null = vĩnh viễn
     */
    StatusChange suspendFromReport(UUID userId, Instant until, String reason);

    /** BR-33: ẩn và đăng xuất ngay, xoá hẳn sau account.deletion_grace_days ngày. */
    StatusChange deleteByAdmin(UUID userId);

    /** BR-33: số ngày giữ dữ liệu trước khi xoá hẳn (account.deletion_grace_days). */
    int deletionGraceDays();

    LearnerCounts learnerCounts(Instant from, Instant to, ZoneId zone);

    /** Số learner đăng ký theo ngày ở {@code zone}, created_at trong [from, to); ngày không có ai thì không có khoá. */
    Map<LocalDate, Long> newLearnersPerDay(Instant from, Instant to, ZoneId zone);

    /**
     * API-71: số learner đã đăng ký trước {@code before}, cùng điều kiện với {@code totalLearners}. Tài khoản đã xoá
     * hẳn hoặc đang chờ xoá không được tính, kể cả khi lúc đó còn hoạt động.
     */
    long learnersRegisteredBefore(Instant before);

    /** K21: số tài khoản còn chờ đồng bộ cấm/gỡ cấm sang Supabase Auth. */
    long pendingAuthSync();

    /** K21: thử lại các tác vụ đồng bộ đến hạn; trả số tác vụ đã xong. */
    int retryAuthSync();

    /** {@code sortField} thuộc {@link #SORT_FIELDS}; null = createdAt giảm dần. */
    record UserQuery(String q, String status, String cefrLevel, Instant registeredFrom, Instant registeredTo,
            String sortField, boolean sortAscending, int page, int limit) {
    }

    /** {@code deletionScheduledAt}: ngày xoá vĩnh viễn khi pending_deletion (C7). */
    record UserRow(UUID userId, String fullName, String email, String username, String avatarUrl, String role,
            String status, String cefrLevel, Instant createdAt, Instant suspendedUntil, String suspendReason,
            Instant deletionRequestedAt, Instant deletionScheduledAt) {
    }

    record UserPage(List<UserRow> items, int page, int limit, long total) {
    }

    /** {@code authSync}: done | pending (K21). */
    record StatusChange(UUID userId, String before, String after, Instant suspendedUntil, String reason,
            Instant deletionScheduledAt, String authSync) {
    }

    /** {@code reason}: not_found, target_is_admin, already_suspended, pending_deletion, not_suspended. */
    record Skipped(UUID userId, String reason) {
    }

    record BulkResult(List<StatusChange> succeeded, List<Skipped> skipped) {
    }

    /** {@code newPerDay}: theo ngày ở {@code zone}; {@code byLevel}: learner đang hoạt động theo cấp (null = chưa xếp). */
    record LearnerCounts(long totalLearners, long newLearners, Map<LocalDate, Long> newPerDay,
            Map<String, Long> byLevel) {
    }
}
