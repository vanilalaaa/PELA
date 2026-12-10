package com.pela.platform.application.port.in;

import com.pela.platform.application.port.out.AppFeedbackPort.RatingRow;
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

    /** range: month (trend 12 tuần) | year (trend 12 tháng), K26. */
    RatingsView ratings(String range, int page, int limit);

    RatingSummary ratingSummary();

    /** K29: thử xoá lại ảnh của báo cáo đã đóng mà lần trước Storage lỗi; trả số ảnh đã xoá. */
    int purgeClosedScreenshots();

    /** status: open | closed; category, source: null = tất cả; from/to: ngày theo múi giờ Admin (C15). */
    record ReportQuery(String status, String category, String source, LocalDate from, LocalDate to,
            boolean includeCounts, int page, int limit) {
    }

    /** {@code counts}: null nếu không xin include=counts. */
    record Page<T>(List<T> items, int page, int limit, long total, Map<String, Long> counts) {
    }

    record Party(UUID userId, String fullName, String username, String avatarUrl, String status) {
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

    record RatingsView(RatingSummary summary, List<TrendPoint> trend, List<RatingRow> items, int page, int limit,
            long total) {
    }
}
