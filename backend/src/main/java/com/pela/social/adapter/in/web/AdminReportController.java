package com.pela.social.adapter.in.web;

import com.pela.shared.adapter.in.web.CurrentUserId;
import com.pela.shared.application.usecase.AdminInputs;
import com.pela.social.application.port.in.UserReportAdminUseCase;
import com.pela.social.application.port.in.UserReportAdminUseCase.BanResult;
import com.pela.social.application.port.in.UserReportAdminUseCase.BatchResult;
import com.pela.social.application.port.in.UserReportAdminUseCase.ListQuery;
import com.pela.social.application.port.in.UserReportAdminUseCase.ReportPage;
import com.pela.social.application.port.in.UserReportAdminUseCase.ReportView;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** UC-29 tab User (quyền Admin kiểm ở AdminAccessInterceptor cho mọi /v1/admin/**). */
@RestController
@RequestMapping("/v1/admin/reports")
public class AdminReportController {

    private final UserReportAdminUseCase reports;

    public AdminReportController(UserReportAdminUseCase reports) {
        this.reports = reports;
    }

    @GetMapping
    public ReportPage list(@RequestParam(defaultValue = "open") String status,
            @RequestParam(required = false) String reason,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String sort, @RequestParam(required = false) String include,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int limit) {
        return reports.list(new ListQuery(status, reason, from, to, sort, AdminInputs.includeCounts(include), page,
                limit));
    }

    @GetMapping("/{reportId}")
    public ReportView detail(@PathVariable UUID reportId) {
        return reports.detail(reportId);
    }

    @PostMapping("/{reportId}/ban")
    public BanResult ban(@CurrentUserId UUID adminId, @PathVariable UUID reportId, @RequestBody BanRequest body) {
        return reports.ban(adminId, reportId, Boolean.TRUE.equals(body.permanent()) ? null : body.days(),
                body.reason());
    }

    @PostMapping("/{reportId}/ignore")
    public ReportView ignore(@CurrentUserId UUID adminId, @PathVariable UUID reportId) {
        return reports.ignore(adminId, reportId);
    }

    @PostMapping("/ignore-batch")
    public BatchResult ignoreAll(@CurrentUserId UUID adminId, @RequestBody IgnoreBatchRequest body) {
        return reports.ignoreAll(adminId, body.reportIds());
    }

    public record IgnoreBatchRequest(List<UUID> reportIds) {
    }

    /** {@code permanent = true} bỏ qua {@code days}; không permanent thì days bắt buộc. */
    public record BanRequest(Integer days, Boolean permanent, String reason) {
    }
}
