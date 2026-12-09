package com.pela.notification.application.port.in;

/** Job SendDailyReminders và NotifyStreakAtRisk theo giờ local của learner (CI-2, BR-5). */
public interface SendRemindersUseCase {

    /** @return số nhắc đã gửi */
    int sendDailyReminders();

    int notifyStreakAtRisk();
}
