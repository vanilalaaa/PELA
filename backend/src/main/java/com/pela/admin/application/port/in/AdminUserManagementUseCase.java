package com.pela.admin.application.port.in;

import com.pela.admin.application.port.in.AdminActivityLogUseCase.LogEntry;
import com.pela.identity.application.port.in.UserAdministrationUseCase.BulkResult;
import com.pela.identity.application.port.in.UserAdministrationUseCase.StatusChange;
import com.pela.identity.application.port.in.UserAdministrationUseCase.UserRow;
import com.pela.social.application.port.in.UserReportAdminUseCase.ReportSummary;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** UC-16 (tài khoản learner), UC-17 (danh bạ Admin, hồ sơ của mình). Mọi thay đổi ghi nhật ký (BR-35). */
public interface AdminUserManagementUseCase {

    LearnerPage learners(LearnerQuery query);

    LearnerDetail learner(UUID userId);

    /** @param days null = vĩnh viễn */
    BulkResult suspend(UUID adminId, List<UUID> userIds, Integer days, String reason);

    BulkResult unsuspend(UUID adminId, List<UUID> userIds);

    StatusChange delete(UUID adminId, UUID userId);

    List<UserRow> admins(String query);

    AdminDetail admin(UUID adminId);

    /** UC-17 bước 3: Admin chỉ đổi họ tên của chính mình (ảnh đại diện qua POST /v1/account/avatar). */
    UserRow updateMe(UUID adminId, String fullName);

    /** from/to: ngày đăng ký theo múi giờ Admin (C15); sort: trường:asc|desc (C1b). */
    record LearnerQuery(String q, String status, String cefrLevel, LocalDate from, LocalDate to, String sort,
            boolean includeCounts, int page, int limit) {
    }

    record LearnerRow(UserRow user, int lessonsCompleted) {
    }

    /** {@code counts}: null nếu không xin include=counts. */
    record LearnerPage(List<LearnerRow> items, int page, int limit, long total, Map<String, Long> counts,
            int deletionGraceDays) {
    }

    /** {@code allTimeRank}: null nếu chưa có sao. */
    record LearnerDetail(UserRow user, int starTotal, Integer allTimeRank, int currentStreak, int lessonsCompleted,
            int wordsLearned, int finalTestsPassed, ReportSummary reportsAbout, ReportSummary reportsBy,
            List<Activity> activity, int deletionGraceDays) {
    }

    /**
     * API-76. {@code source}: lesson, daily, weekly, writing, listening, final_test. {@code title}: null nếu không có
     * tên; {@code lessonOrder}: chỉ lesson; {@code passed}: chỉ final_test (stars = 0).
     */
    record Activity(String source, UUID refId, String title, Integer lessonOrder, Boolean passed, int stars,
            Instant occurredAt) {
    }

    record AdminDetail(UserRow admin, List<LogEntry> recentActions) {
    }
}
