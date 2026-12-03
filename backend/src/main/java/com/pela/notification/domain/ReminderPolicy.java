package com.pela.notification.domain;

import java.time.LocalTime;

/**
 * Khi nào gửi nhắc học (CI-2, SI-4). Job chạy định kỳ; khoá chống trùng theo ngày local bảo đảm mỗi loại tối đa 1 lần
 * mỗi ngày, nên chỉ cần "đã tới giờ" thay vì đúng một khung giờ.
 */
public final class ReminderPolicy {

    private ReminderPolicy() {
    }

    public static boolean dailyReminderDue(NotificationPreferences prefs, LocalTime localNow, boolean activeToday) {
        return prefs.allows(NotificationType.DAILY_REMINDER) && !activeToday && !localNow.isBefore(prefs.remindTime());
    }

    public static boolean streakAtRiskDue(NotificationPreferences prefs, LocalTime localNow, LocalTime threshold,
            boolean atRisk) {
        return prefs.allows(NotificationType.STREAK_AT_RISK) && atRisk && !localNow.isBefore(threshold);
    }

    public static String dedupeKey(NotificationType type, Object scope) {
        return type.code() + ":" + scope;
    }
}
