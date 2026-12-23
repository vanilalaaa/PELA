package com.pela.social.adapter.in.job;

import com.pela.social.application.port.in.UserReportAdminUseCase;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** DI-7: xoá báo cáo người dùng đã đóng quá hạn giữ (mặc định 05:00 mỗi ngày). */
@Component
public class UserReportPurgeJob {

    private static final Logger log = LoggerFactory.getLogger(UserReportPurgeJob.class);

    private final UserReportAdminUseCase reports;

    public UserReportPurgeJob(UserReportAdminUseCase reports) {
        this.reports = reports;
    }

    @Scheduled(cron = "${pela.jobs.user-report-purge-cron:0 0 5 * * *}")
    public void run() {
        int deleted = reports.purgeClosed();
        if (deleted > 0) {
            log.info("Deleted {} expired user reports", deleted);
        }
    }
}
