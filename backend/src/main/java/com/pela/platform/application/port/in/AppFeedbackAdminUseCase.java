package com.pela.platform.application.port.in;

import com.pela.platform.application.port.out.AppFeedbackPort.RatingSummary;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** UC-29 tab App (báo cáo sự cố), UC-20 A1 / Admin.Ratings.View (đánh giá ứng dụng). */
public interface AppFeedbackAdminUseCase {

    Set<String> CATEGORIES = Set.of("bug", "wrong_content", "suggestion", "other");
    Set<String> SOURCES = Set.of("settings", "shake");

    Page<AdminReport> reports(ReportQuery query);

    AdminReport report(UUID reportId);

    /** Đóng và xoá ảnh chụp trong cùng thao tác (DI-7, K29). */
    AdminReport resolve(UUID adminId, UUID reportId, String note);

    AdminReport dismiss(UUID adminId, UUID reportId, String note);

    /**
     * range: week (trend 7 ngày, API-72) | month (12 tuần) | year (12 tháng), K26. {@code stars} (1–5, null = tất cả)
     * chỉ lọc danh sách và total; summary và trend luôn tính trên mọi đánh giá.
     */
    RatingsView ratings(String range, Integer stars, int page, int limit);

    RatingSummary ratingSummary();

    /** K29: thử xoá lại ảnh của báo cáo đã đóng mà lần trước Storage lỗi; trả số ảnh đã xoá. */
    int purgeClosedScreenshots();

    /** DI-7: xoá báo cáo sự cố đã đóng quá {@code report.closed_retention_days} ngày; trả số báo cáo đã xoá. */
    int purgeClosedReports();

    /** status: open | closed; category, source: null = tất cả; from/to: ngày theo múi giờ Admin (C15). */
    record ReportQuery(String status, String category, String source, LocalDate from, LocalDate to,
            boolean includeCounts, int page, int limit) {
    }

    /** {@code counts}: null nếu không xin include=counts. */
    record Page<T>(List<T> items, int page, int limit, long total, Map<String, Long> counts) {
    }

    /** {@code suspendedUntil}: chỉ khi status = suspended; null = vĩnh viễn (API-74). */
    record Party(UUID userId, String fullName, String username, String avatarUrl, String status,
            Instant suspendedUntil) {
    }

    /** {@code type}: question | clip. */
    record Related(String type, UUID id, String title, String status) {
    }

    record Screenshot(String url, Instant expiresAt) {
    }

    record AdminReport(UUID reportId, UUID userId, String category, String message, String source,
            Map<String, Object> context, UUID questionId, UUID clipId, Party reporter, Related related,
            Screenshot screenshot, String status, String resolutionNote, UUID resolvedBy, Instant resolvedAt,
            Instant createdAt) {
    }

    record TrendPoint(LocalDate period, Double average, long count) {
    }

    /** API-72: người đánh giá; không có email. */
    record Reviewer(UUID userId, String fullName, String avatarUrl) {
    }

    /** {@code userId}, {@code reviewer}: null khi tài khoản đã xoá hẳn. */
    record RatingItem(UUID ratingId, UUID userId, Reviewer reviewer, int stars, String comment, String appVersion,
            Instant createdAt) {
    }

    record RatingsView(RatingSummary summary, List<TrendPoint> trend, List<RatingItem> items, int page, int limit,
            long total) {
    }
}
