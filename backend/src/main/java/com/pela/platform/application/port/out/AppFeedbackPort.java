package com.pela.platform.application.port.out;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public interface AppFeedbackPort {

    void insertRating(UUID ratingId, UUID userId, int stars, String comment, String appVersion, Instant at);

    Optional<StoredReport> findReport(UUID reportId);

    /** questionId/clipId không tồn tại thì lưu null. @return false nếu report_id đã có */
    boolean insertReport(NewReport report);

    java.util.List<ReportRow> pageReports(boolean closed, int offset, int limit);

    long countReports(boolean closed);

    Optional<ReportRow> findReportRow(UUID reportId);

    /** status: resolved | dismissed. @return false nếu báo cáo không còn mở */
    boolean closeReport(UUID reportId, String status, String note, UUID adminId, Instant at);

    java.util.List<RatingRow> pageRatings(int offset, int limit);

    long countRatings();

    RatingSummary ratingSummary();

    record ReportRow(UUID reportId, UUID userId, String category, String message, String source,
            Map<String, Object> context, UUID questionId, UUID clipId, String screenshotPath, String status,
            String resolutionNote, UUID resolvedBy, Instant resolvedAt, Instant createdAt) {
    }

    record RatingRow(UUID ratingId, UUID userId, int stars, String comment, String appVersion, Instant createdAt) {
    }

    /** {@code distribution}: số lượt theo số sao 1..5. */
    record RatingSummary(double average, long count, Map<Integer, Long> distribution) {
    }

    record NewReport(UUID reportId, UUID userId, String category, String message, String source,
            Map<String, String> context, UUID questionId, UUID clipId, Instant createdAt) {
    }

    record StoredReport(UUID reportId, UUID userId, String status, Instant createdAt) {
    }
}
