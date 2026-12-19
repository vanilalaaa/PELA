package com.pela.platform.application.port.in;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/** UC-28 đánh giá ứng dụng, UC-31 báo cáo sự cố (idempotent theo reportId do client sinh). */
public interface AppFeedbackUseCase {

    UUID rate(UUID userId, Integer stars, String comment, String appVersion);

    /** 409 REPORT_ID_CONFLICT nếu reportId đã là của người khác; 422 VALIDATION_FAILED. */
    AppReportReceipt report(UUID userId, ReportCommand command);

    /** Báo cáo này của người dùng đã được ghi chưa (đồng bộ: phân biệt accepted / duplicate). */
    boolean reported(UUID userId, UUID reportId);

    record ReportCommand(UUID reportId, String category, String message, String source, Map<String, String> context,
            UUID questionId, UUID clipId) {
    }

    record AppReportReceipt(UUID reportId, String status, Instant createdAt) {
    }
}
