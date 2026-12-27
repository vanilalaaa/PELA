package com.pela.platform.adapter.in.web;

import com.pela.platform.application.port.in.AppFeedbackAdminUseCase;
import com.pela.platform.application.port.in.AppFeedbackAdminUseCase.Page;
import com.pela.platform.application.port.in.AppFeedbackAdminUseCase.RatingsView;
import com.pela.platform.application.port.in.AppFeedbackAdminUseCase.AdminReport;
import com.pela.platform.application.port.in.AppFeedbackAdminUseCase.ReportQuery;
import com.pela.shared.application.usecase.AdminInputs;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import com.pela.shared.adapter.in.web.CurrentUserId;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** UC-29 tab App, UC-20 A1 (quyền Admin kiểm ở AdminAccessInterceptor). */
@RestController
public class AdminAppFeedbackController {

    private final AppFeedbackAdminUseCase feedback;

    public AdminAppFeedbackController(AppFeedbackAdminUseCase feedback) {
        this.feedback = feedback;
    }

    @GetMapping("/v1/admin/app-reports")
    public Page<AdminReport> reports(@RequestParam(defaultValue = "open") String status,
            @RequestParam(required = false) String category, @RequestParam(required = false) String source,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String include,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int limit) {
        return feedback.reports(new ReportQuery(status, category, source, from, to,
                AdminInputs.includeCounts(include), page, limit));
    }

    @GetMapping("/v1/admin/app-reports/{reportId}")
    public AdminReport report(@PathVariable UUID reportId) {
        return feedback.report(reportId);
    }

    @PostMapping("/v1/admin/app-reports/{reportId}/resolve")
    public AdminReport resolve(@CurrentUserId UUID adminId, @PathVariable UUID reportId,
            @RequestBody(required = false) NoteRequest body) {
        return feedback.resolve(adminId, reportId, body == null ? null : body.note());
    }

    @PostMapping("/v1/admin/app-reports/{reportId}/dismiss")
    public AdminReport dismiss(@CurrentUserId UUID adminId, @PathVariable UUID reportId,
            @RequestBody(required = false) NoteRequest body) {
        return feedback.dismiss(adminId, reportId, body == null ? null : body.note());
    }

    @GetMapping("/v1/admin/app-ratings")
    public RatingsView ratings(@RequestParam(defaultValue = "month") String range,
            @RequestParam(required = false) Integer stars, @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int limit) {
        return feedback.ratings(range, stars, page, limit);
    }

    public record NoteRequest(String note) {
    }
}
