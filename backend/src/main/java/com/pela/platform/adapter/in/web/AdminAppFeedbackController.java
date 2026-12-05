package com.pela.platform.adapter.in.web;

import com.pela.platform.application.port.in.AppFeedbackAdminUseCase;
import com.pela.platform.application.port.in.AppFeedbackAdminUseCase.Page;
import com.pela.platform.application.port.in.AppFeedbackAdminUseCase.RatingsView;
import com.pela.platform.application.port.out.AppFeedbackPort.ReportRow;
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
    public Page<ReportRow> reports(@RequestParam(defaultValue = "open") String status,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int limit) {
        return feedback.reports(status, page, limit);
    }

    @GetMapping("/v1/admin/app-reports/{reportId}")
    public ReportRow report(@PathVariable UUID reportId) {
        return feedback.report(reportId);
    }

    @PostMapping("/v1/admin/app-reports/{reportId}/resolve")
    public ReportRow resolve(@CurrentUserId UUID adminId, @PathVariable UUID reportId,
            @RequestBody(required = false) NoteRequest body) {
        return feedback.resolve(adminId, reportId, body == null ? null : body.note());
    }

    @PostMapping("/v1/admin/app-reports/{reportId}/dismiss")
    public ReportRow dismiss(@CurrentUserId UUID adminId, @PathVariable UUID reportId,
            @RequestBody(required = false) NoteRequest body) {
        return feedback.dismiss(adminId, reportId, body == null ? null : body.note());
    }

    @GetMapping("/v1/admin/app-ratings")
    public RatingsView ratings(@RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int limit) {
        return feedback.ratings(page, limit);
    }

    public record NoteRequest(String note) {
    }
}
