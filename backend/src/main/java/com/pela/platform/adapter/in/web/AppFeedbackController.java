package com.pela.platform.adapter.in.web;

import com.pela.platform.application.port.in.AppFeedbackUseCase;
import com.pela.platform.application.port.in.AppFeedbackUseCase.AppReportReceipt;
import com.pela.platform.application.port.in.AppFeedbackUseCase.ReportCommand;
import com.pela.platform.application.port.in.AppFeedbackUseCase.ScreenshotUpload;
import com.pela.platform.application.port.in.AppInfoUseCase;
import com.pela.platform.application.port.in.AppInfoUseCase.About;
import com.pela.platform.application.port.in.AppInfoUseCase.Help;
import com.pela.shared.adapter.in.web.CurrentUserId;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Mục 6.2.9: đánh giá ứng dụng (UC-28), báo cáo sự cố (UC-31), trợ giúp và giới thiệu. */
@RestController
public class AppFeedbackController {

    private final AppFeedbackUseCase feedback;
    private final AppInfoUseCase info;

    public AppFeedbackController(AppFeedbackUseCase feedback, AppInfoUseCase info) {
        this.feedback = feedback;
        this.info = info;
    }

    @PostMapping("/v1/app-rating")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, UUID> rate(@CurrentUserId UUID userId, @RequestBody RatingRequest body) {
        return Map.of("ratingId", feedback.rate(userId, body.stars(), body.comment(), body.appVersion()));
    }

    @PostMapping("/v1/app-reports")
    public AppReportReceipt report(@CurrentUserId UUID userId, @RequestBody ReportRequest body) {
        return feedback.report(userId, new ReportCommand(body.reportId(), body.category(), body.message(),
                body.source(), body.context(), body.questionId(), body.clipId(), body.screenshotPath()));
    }

    @PostMapping("/v1/app-reports/screenshot-upload")
    public ScreenshotUpload signScreenshotUpload(@CurrentUserId UUID userId, @RequestBody ScreenshotUploadRequest body) {
        return feedback.signScreenshotUpload(userId, body.contentType(), body.bytes());
    }

    @GetMapping("/v1/settings/help")
    public Help help(@RequestParam(defaultValue = "vi") String lang) {
        return info.help(lang);
    }

    @GetMapping("/v1/settings/about")
    public About about(@RequestParam(defaultValue = "vi") String lang) {
        return info.about(lang);
    }

    public record RatingRequest(Integer stars, String comment, String appVersion) {
    }

    public record ReportRequest(UUID reportId, String category, String message, String source,
            Map<String, String> context, UUID questionId, UUID clipId, String screenshotPath) {
    }

    public record ScreenshotUploadRequest(String contentType, Long bytes) {
    }
}
