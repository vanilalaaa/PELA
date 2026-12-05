package com.pela.social.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** UC-29 tab User: báo cáo người dùng, Ban (N ngày / vĩnh viễn) hoặc Bỏ qua; ghi nhật ký (BR-35). */
public interface UserReportAdminUseCase {

    /** status: open | closed. */
    ReportPage list(String status, int page, int limit);

    ReportView detail(UUID reportId);

    /**
     * Khoá người bị báo cáo (UC-16) và đóng mọi báo cáo đang mở về họ (UC-29 POST-2). Người bị báo cáo đã xoá / chờ
     * xoá thì báo cáo tự đóng (dismissed, UC-29 E1). @param days null = vĩnh viễn
     */
    ReportView ban(UUID adminId, UUID reportId, Integer days, String reason);

    ReportView ignore(UUID adminId, UUID reportId);

    /** Lịch sử báo cáo về một learner (Admin.Accounts.Detail). */
    List<ReportView> aboutUser(UUID userId, int limit);

    record Party(UUID userId, String fullName, String username, String avatarUrl, String status) {
    }

    record ReportView(UUID reportId, Party reporter, Party reported, String reason, String note, String status,
            String action, Integer banDays, int openReportsAboutReported, UUID resolvedBy, Instant resolvedAt,
            Instant createdAt) {
    }

    record ReportPage(List<ReportView> items, int page, int limit, long total) {
    }
}
