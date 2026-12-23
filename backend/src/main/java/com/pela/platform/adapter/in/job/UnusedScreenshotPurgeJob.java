package com.pela.platform.adapter.in.job;

import com.pela.platform.application.port.in.AppFeedbackUseCase;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** UC-31, SEC-7: xoá ảnh chụp đã tải lên mà không báo cáo sự cố nào dùng (mặc định 04:45 mỗi ngày). */
@Component
public class UnusedScreenshotPurgeJob {

    private static final Logger log = LoggerFactory.getLogger(UnusedScreenshotPurgeJob.class);

    private final AppFeedbackUseCase feedback;

    public UnusedScreenshotPurgeJob(AppFeedbackUseCase feedback) {
        this.feedback = feedback;
    }

    @Scheduled(cron = "${pela.jobs.unused-screenshot-purge-cron:0 45 4 * * *}")
    public void run() {
        int deleted = feedback.purgeUnusedScreenshots();
        if (deleted > 0) {
            log.info("Deleted {} unused app report screenshots", deleted);
        }
    }
}
