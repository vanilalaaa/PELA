package com.pela.social.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** UC-29 tab User: báo cáo người dùng, Ban (N ngày / vĩnh viễn) hoặc Bỏ qua; ghi nhật ký (BR-35). */
public interface UserReportAdminUseCase {

    Set<String> REASONS = Set.of("spam", "offensive_name", "impersonation", "inappropriate_avatar", "other");

    ReportPage list(ListQuery query);

    ReportView detail(UUID reportId);

    /**
     * Khoá người bị báo cáo (UC-16) và đóng mọi báo cáo đang mở về họ (UC-29 POST-2). Đang bị khoá thì giữ thời hạn
     * dài hơn (ADR 0012); chờ xoá → 409 ACCOUNT_PENDING_DELETION. @param days null = vĩnh viễn
     */
    BanResult ban(UUID adminId, UUID reportId, Integer days, String reason);

    ReportView ignore(UUID adminId, UUID reportId);

    /**
     * API-33: bỏ qua nhiều báo cáo, mỗi báo cáo một transaction + một dòng nhật ký. Báo cáo không xử lý được vào
     * {@code skipped} (not_found | already_closed), không làm hỏng các báo cáo còn lại; id trùng chỉ tính một lần.
     */
    BatchResult ignoreAll(UUID adminId, List<UUID> reportIds);

    /** DI-7: xoá báo cáo đã đóng quá {@code report.closed_retention_days} ngày; trả số báo cáo đã xoá. */
    int purgeClosed();

    /** report_id → người bị báo cáo (nhãn đối tượng ở nhật ký, API-70); báo cáo không còn thì không có khoá. */
    Map<UUID, UUID> reportedUsers(java.util.Collection<UUID> reportIds);

    record BatchResult(List<UUID> succeeded, List<Skipped> skipped) {
    }

    record Skipped(UUID id, String reason) {
    }

    /** Báo cáo VỀ learner (Admin.Accounts.Detail, C8). */
    ReportSummary aboutUser(UUID userId, int limit);

    /** Báo cáo DO learner gửi (C8); openCount = số báo cáo đang mở. */
    ReportSummary byUser(UUID userId, int limit);

    /** status: open | closed; from/to: ngày theo múi giờ Admin (C15); sort: createdAt:asc|desc. */
    record ListQuery(String status, String reason, java.time.LocalDate from, java.time.LocalDate to, String sort,
            boolean includeCounts, int page, int limit) {
    }

    /** {@code suspendedUntil}: chỉ khi status = suspended; null = vĩnh viễn (API-74). */
    record Party(UUID userId, String fullName, String username, String avatarUrl, String status,
            Instant suspendedUntil) {
    }

    record ReportView(UUID reportId, Party reporter, Party reported, String reason, String note, String status,
            String action, Integer banDays, int openReportsAboutReported, UUID resolvedBy, Instant resolvedAt,
            Instant createdAt) {
    }

    /** {@code counts}: null nếu không xin include=counts. */
    record ReportPage(List<ReportView> items, int page, int limit, long total, Map<String, Long> counts) {
    }

    record ReportSummary(long total, int openCount, List<ReportView> items) {
    }

    record BanResult(BannedReport report, BannedUser user, List<UUID> closedReportIds, String authSync) {
    }

    record BannedReport(UUID reportId, String status, Instant resolvedAt) {
    }

    record BannedUser(UUID userId, String status, Instant suspendedUntil) {
    }
}
