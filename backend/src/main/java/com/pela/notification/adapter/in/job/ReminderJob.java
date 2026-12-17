package com.pela.notification.adapter.in.job;

import com.pela.notification.application.port.in.SendRemindersUseCase;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** SendDailyReminders và NotifyStreakAtRisk (CI-2): quét theo giờ local, mỗi loại tối đa 1 lần/ngày/learner. */
@Component
public class ReminderJob {

    private static final Logger log = LoggerFactory.getLogger(ReminderJob.class);

    private final SendRemindersUseCase reminders;

    public ReminderJob(SendRemindersUseCase reminders) {
        this.reminders = reminders;
    }

    @Scheduled(cron = "${pela.jobs.daily-reminder-cron:0 */15 * * * *}")
    public void dailyReminders() {
        int sent = reminders.sendDailyReminders();
        if (sent > 0) {
            log.info("Sent {} daily reminders", sent);
        }
    }

    @Scheduled(cron = "${pela.jobs.streak-at-risk-cron:0 5/15 * * * *}")
    public void streakAtRisk() {
        int sent = reminders.notifyStreakAtRisk();
        if (sent > 0) {
            log.info("Sent {} streak-at-risk reminders", sent);
        }
    }
}
