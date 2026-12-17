package com.pela.platform.adapter.in.job;

import com.pela.platform.application.port.in.AppFeedbackAdminUseCase;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** DI-7, K29: xoá lại ảnh chụp của báo cáo sự cố đã đóng mà lần xoá trước Storage lỗi. */
@Component
public class ScreenshotCleanupJob {

    private static final Logger log = LoggerFactory.getLogger(ScreenshotCleanupJob.class);

    private final AppFeedbackAdminUseCase feedback;

    public ScreenshotCleanupJob(AppFeedbackAdminUseCase feedback) {
        this.feedback = feedback;
    }

    @Scheduled(fixedDelayString = "${pela.jobs.screenshot-cleanup-delay:PT15M}")
    public void run() {
        int deleted = feedback.purgeClosedScreenshots();
        if (deleted > 0) {
            log.info("Deleted {} app report screenshots", deleted);
        }
    }
}
