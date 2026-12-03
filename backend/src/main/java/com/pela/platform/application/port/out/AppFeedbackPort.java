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

    record NewReport(UUID reportId, UUID userId, String category, String message, String source,
            Map<String, String> context, UUID questionId, UUID clipId, Instant createdAt) {
    }

    record StoredReport(UUID reportId, UUID userId, String status, Instant createdAt) {
    }
}
