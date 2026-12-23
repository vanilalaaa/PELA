package com.pela.platform.adapter.in.job;

import com.pela.platform.application.port.in.AppFeedbackAdminUseCase;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** DI-7: xoá báo cáo sự cố đã đóng quá hạn giữ (mặc định 05:05 mỗi ngày). */
@Component
public class AppReportPurgeJob {

    private static final Logger log = LoggerFactory.getLogger(AppReportPurgeJob.class);

    private final AppFeedbackAdminUseCase reports;

    public AppReportPurgeJob(AppFeedbackAdminUseCase reports) {
        this.reports = reports;
    }

    @Scheduled(cron = "${pela.jobs.app-report-purge-cron:0 5 5 * * *}")
    public void run() {
        int deleted = reports.purgeClosedReports();
        if (deleted > 0) {
            log.info("Deleted {} expired app reports", deleted);
        }
    }
}
