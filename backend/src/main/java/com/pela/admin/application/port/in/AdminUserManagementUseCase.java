package com.pela.admin.application.port.in;

import com.pela.admin.application.port.in.AdminActivityLogUseCase.LogEntry;
import com.pela.identity.application.port.in.UserAdministrationUseCase.StatusChange;
import com.pela.identity.application.port.in.UserAdministrationUseCase.UserQuery;
import com.pela.identity.application.port.in.UserAdministrationUseCase.UserRow;
import com.pela.social.application.port.in.UserReportAdminUseCase.ReportView;
import java.util.List;
import java.util.UUID;

/** UC-16 (tài khoản learner), UC-17 (danh bạ Admin, hồ sơ của mình). Mọi thay đổi ghi nhật ký (BR-35). */
public interface AdminUserManagementUseCase {

    LearnerPage learners(UserQuery query);

    LearnerDetail learner(UUID userId);

    /** @param days null = vĩnh viễn */
    List<StatusChange> suspend(UUID adminId, List<UUID> userIds, Integer days, String reason);

    List<StatusChange> unsuspend(UUID adminId, List<UUID> userIds);

    StatusChange delete(UUID adminId, UUID userId);

    List<UserRow> admins(String query);

    AdminDetail admin(UUID adminId);

    /** UC-17 bước 3: Admin chỉ đổi họ tên của chính mình (ảnh đại diện qua POST /v1/account/avatar). */
    UserRow updateMe(UUID adminId, String fullName);

    record LearnerRow(UserRow user, int lessonsCompleted) {
    }

    record LearnerPage(List<LearnerRow> items, int page, int limit, long total) {
    }

    record LearnerDetail(UserRow user, int starTotal, int currentStreak, int lessonsCompleted, int wordsLearned,
            int finalTestsPassed, List<ReportView> reports) {
    }

    record AdminDetail(UserRow admin, List<LogEntry> recentActions) {
    }
}
