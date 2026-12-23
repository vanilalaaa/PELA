package com.pela.platform.application.port.in;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/** UC-28 đánh giá ứng dụng, UC-31 báo cáo sự cố (idempotent theo reportId do client sinh). */
public interface AppFeedbackUseCase {

    UUID rate(UUID userId, Integer stars, String comment, String appVersion);

    /**
     * URL để app tải ảnh chụp thẳng lên bucket riêng tư, chỉ image/jpeg và image/png, tối đa
     * {@code report.screenshot_max_kb}. 422 VALIDATION_FAILED khi kiểu hoặc dung lượng sai.
     */
    ScreenshotUpload signScreenshotUpload(UUID userId, String contentType, Long bytes);

    /** Xoá ảnh đã cấp URL quá {@code report.screenshot_unused_days} ngày mà không báo cáo nào dùng. Trả số ảnh đã xoá. */
    int purgeUnusedScreenshots();

    /**
     * 409 REPORT_ID_CONFLICT nếu reportId đã là của người khác; 422 VALIDATION_FAILED, gồm cả screenshotPath không do
     * server cấp cho người này, đã dùng cho báo cáo khác, hoặc tệp sai kiểu/quá lớn.
     */
    AppReportReceipt report(UUID userId, ReportCommand command);

    /** Báo cáo này của người dùng đã được ghi chưa (đồng bộ: phân biệt accepted / duplicate). */
    boolean reported(UUID userId, UUID reportId);

    record ReportCommand(UUID reportId, String category, String message, String source, Map<String, String> context,
            UUID questionId, UUID clipId, String screenshotPath) {
    }

    record ScreenshotUpload(String path, String uploadUrl, Instant expiresAt) {
    }

    record AppReportReceipt(UUID reportId, String status, Instant createdAt) {
    }
}
