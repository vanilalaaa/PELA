package com.pela.social.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** UC-26: báo cáo người dùng; reportId do client sinh để gửi lại an toàn. */
public interface UserReportUseCase {

    List<ReasonView> reasons();

    /** 404 USER_NOT_FOUND, 409 REPORT_PENDING (UC-26 E1), 422 VALIDATION_FAILED / CANNOT_REPORT_SELF. */
    ReportReceipt report(UUID userId, UUID reportId, UUID targetId, String reason, String note);

    record ReasonView(String code, boolean requiresNote, int noteMaxLength) {
    }

    record ReportReceipt(UUID reportId, String status, Instant createdAt) {
    }
}
