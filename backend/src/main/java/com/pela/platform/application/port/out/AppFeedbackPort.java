package com.pela.platform.application.port.out;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public interface AppFeedbackPort {

    void insertRating(UUID ratingId, UUID userId, int stars, String comment, String appVersion, Instant at);

    Optional<StoredReport> findReport(UUID reportId);

    /** questionId/clipId không tồn tại thì lưu null. @return false nếu report_id hoặc ảnh đã có ở báo cáo khác */
    boolean insertReport(NewReport report);

    /** Ảnh đã gắn với một báo cáo nào đó chưa. */
    boolean screenshotInUse(String path);

    void recordScreenshotUpload(String path, Instant signedAt);

    /** Ảnh cấp URL trước {@code before}, xếp theo đường dẫn, bắt đầu sau {@code afterPath} (null = từ đầu). */
    java.util.List<String> screenshotUploadsBefore(Instant before, String afterPath, int limit);

    void forgetScreenshotUpload(String path);

    java.util.List<ReportRow> pageReports(ReportFilter filter, int offset, int limit);

    long countReports(ReportFilter filter);

    /** open / closed (không theo bộ lọc, C2). */
    Map<String, Long> countReportsByStatus();

    /** K29: báo cáo đã đóng còn ảnh chụp chưa xoá được. */
    java.util.List<ReportRow> closedWithScreenshot(int limit);

    void clearScreenshot(UUID reportId);

    /**
     * K26: trung bình theo kỳ ({@code unit} = day | week | month) theo {@code zone}, created_at trong [from, to).
     * Chỉ trả kỳ có đánh giá; khoá = ngày đầu kỳ.
     */
    Map<java.time.LocalDate, TrendPoint> ratingTrend(Instant from, Instant to, java.time.ZoneId zone, String unit);

    Optional<ReportRow> findReportRow(UUID reportId);

    /** status: resolved | dismissed. @return false nếu báo cáo không còn mở */
    boolean closeReport(UUID reportId, String status, String note, UUID adminId, Instant at);

    /** stars null = mọi số sao; mới nhất trước. */
    java.util.List<RatingRow> pageRatings(Integer stars, int offset, int limit);

    long countRatings(Integer stars);

    RatingSummary ratingSummary();

    /**
     * DI-7: xoá báo cáo đã đóng trước {@code before}. Báo cáo còn ảnh chụp chưa xoá được thì để lại, vì xoá dòng là mất đường
     * dẫn ảnh; ScreenshotCleanupJob xoá ảnh xong thì lần sau xoá báo cáo.
     */
    int deleteClosedReportsBefore(Instant before);

    record ReportRow(UUID reportId, UUID userId, String category, String message, String source,
            Map<String, Object> context, UUID questionId, UUID clipId, String screenshotPath, String status,
            String resolutionNote, UUID resolvedBy, Instant resolvedAt, Instant createdAt) {
    }

    /** closed: false = open; null ở các trường còn lại = không lọc; to là mốc loại trừ. */
    record ReportFilter(boolean closed, String category, String source, Instant from, Instant to) {
    }

    record TrendPoint(java.time.LocalDate period, Double average, long count) {
    }

    record RatingRow(UUID ratingId, UUID userId, int stars, String comment, String appVersion, Instant createdAt) {
    }

    /** {@code distribution}: số lượt theo số sao 1..5. */
    record RatingSummary(double average, long count, Map<Integer, Long> distribution) {
    }

    record NewReport(UUID reportId, UUID userId, String category, String message, String source,
            Map<String, String> context, UUID questionId, UUID clipId, String screenshotPath, Instant createdAt) {
    }

    record StoredReport(UUID reportId, UUID userId, String status, Instant createdAt) {
    }
}
