package com.pela.admin.adapter.in.web;

import com.pela.admin.application.port.in.AdminActivityLogUseCase;
import com.pela.admin.application.port.in.AdminActivityLogUseCase.LogPage;
import com.pela.admin.application.port.in.AdminDashboardUseCase;
import com.pela.admin.application.port.in.AdminDashboardUseCase.Dashboard;
import com.pela.admin.application.port.in.AdminUserManagementUseCase;
import com.pela.admin.application.port.in.AdminUserManagementUseCase.AdminDetail;
import com.pela.admin.application.port.in.AdminUserManagementUseCase.LearnerDetail;
import com.pela.admin.application.port.in.AdminUserManagementUseCase.LearnerPage;
import com.pela.identity.application.port.in.UserAdministrationUseCase.StatusChange;
import com.pela.identity.application.port.in.UserAdministrationUseCase.UserQuery;
import com.pela.identity.application.port.in.UserAdministrationUseCase.UserRow;
import com.pela.shared.adapter.in.web.CurrentUserId;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** UC-16, UC-17, UC-20, UC-30 (quyền Admin kiểm ở AdminAccessInterceptor cho mọi /v1/admin/**). */
@RestController
public class AdminUserController {

    private final AdminUserManagementUseCase users;
    private final AdminActivityLogUseCase activity;
    private final AdminDashboardUseCase dashboard;

    public AdminUserController(AdminUserManagementUseCase users, AdminActivityLogUseCase activity,
            AdminDashboardUseCase dashboard) {
        this.users = users;
        this.activity = activity;
        this.dashboard = dashboard;
    }

    @PatchMapping("/v1/admin/me")
    public UserRow updateMe(@CurrentUserId UUID adminId, @RequestBody MeRequest body) {
        return users.updateMe(adminId, body.fullName());
    }

    @GetMapping("/v1/admin/admins")
    public Map<String, List<UserRow>> admins(@RequestParam(required = false) String q) {
        return Map.of("items", users.admins(q));
    }

    @GetMapping("/v1/admin/admins/{adminId}")
    public AdminDetail admin(@PathVariable UUID adminId) {
        return users.admin(adminId);
    }

    /** registeredFrom/registeredTo: ngày (UTC), registeredTo tính hết ngày. */
    @GetMapping("/v1/admin/users")
    public LearnerPage learners(@RequestParam(required = false) String q,
            @RequestParam(required = false) String status, @RequestParam(required = false) String cefrLevel,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate registeredFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate registeredTo,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int limit) {
        return users.learners(new UserQuery(q, status, cefrLevel,
                registeredFrom == null ? null : registeredFrom.atStartOfDay().toInstant(ZoneOffset.UTC),
                registeredTo == null ? null : registeredTo.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC),
                page, limit));
    }

    @GetMapping("/v1/admin/users/{userId}")
    public LearnerDetail learner(@PathVariable UUID userId) {
        return users.learner(userId);
    }

    @PostMapping("/v1/admin/users/suspend")
    public Map<String, List<StatusChange>> suspend(@CurrentUserId UUID adminId, @RequestBody SuspendRequest body) {
        return Map.of("items", users.suspend(adminId, body.userIds(),
                Boolean.TRUE.equals(body.permanent()) ? null : body.days(), body.reason()));
    }

    @PostMapping("/v1/admin/users/unsuspend")
    public Map<String, List<StatusChange>> unsuspend(@CurrentUserId UUID adminId, @RequestBody IdsRequest body) {
        return Map.of("items", users.unsuspend(adminId, body.userIds()));
    }

    @DeleteMapping("/v1/admin/users/{userId}")
    public StatusChange delete(@CurrentUserId UUID adminId, @PathVariable UUID userId) {
        return users.delete(adminId, userId);
    }

    @GetMapping("/v1/admin/dashboard")
    public Dashboard dashboard(@RequestParam(defaultValue = "week") String range) {
        return dashboard.dashboard(range);
    }

    @GetMapping("/v1/admin/activity-log")
    public LogPage activityLog(@RequestParam(required = false) UUID adminId,
            @RequestParam(required = false) String actionType,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int limit) {
        return activity.list(adminId, actionType, from, to, page, limit);
    }

    public record MeRequest(String fullName) {
    }

    /** {@code permanent = true} bỏ qua {@code days}. */
    public record SuspendRequest(List<UUID> userIds, Integer days, Boolean permanent, String reason) {
    }

    public record IdsRequest(List<UUID> userIds) {
    }
}
