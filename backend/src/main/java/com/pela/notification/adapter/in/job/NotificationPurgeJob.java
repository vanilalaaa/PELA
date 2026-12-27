package com.pela.notification.adapter.in.job;

import com.pela.notification.application.port.in.PurgeNotificationsUseCase;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** DI-6: mỗi ngày xoá thông báo quá hạn giữ. */
@Component
public class NotificationPurgeJob {

    private static final Logger log = LoggerFactory.getLogger(NotificationPurgeJob.class);

    private final PurgeNotificationsUseCase purge;

    public NotificationPurgeJob(PurgeNotificationsUseCase purge) {
        this.purge = purge;
    }

    @Scheduled(cron = "${pela.jobs.notification-purge-cron:0 0 4 * * *}")
    public void run() {
        int deleted = purge.purgeExpired();
        if (deleted > 0) {
            log.info("Deleted {} expired notifications", deleted);
        }
    }
}
