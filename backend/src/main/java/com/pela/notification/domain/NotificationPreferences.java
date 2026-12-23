package com.pela.notification.domain;

import java.time.LocalTime;

/** Cài đặt thông báo (UC-27). Mặc định trùng DEFAULT của bảng notification_preference. */
public record NotificationPreferences(boolean masterEnabled, boolean dailyReminder, LocalTime remindTime,
        boolean streakAtRisk, boolean newContent, boolean friendRequest, boolean friendOvertake,
        boolean writingFeedback) {

    public static NotificationPreferences defaults() {
        return new NotificationPreferences(true, true, LocalTime.of(20, 0), true, true, true, true, true);
    }

    /**
     * Có gửi push loại này không (UC-27 A1, ADR 0009). Công tắc không ảnh hưởng hộp thư; loại không có công tắc riêng
     * (huy hiệu, lên cấp) theo công tắc tổng.
     */
    public boolean allowsPush(NotificationType type) {
        if (!masterEnabled) {
            return false;
        }
        return switch (type) {
            case DAILY_REMINDER -> dailyReminder;
            case STREAK_AT_RISK -> streakAtRisk;
            // Không có công tắc riêng: cùng nhóm "lời mời kết bạn"
            case FRIEND_REQUEST, FRIEND_ACCEPTED -> friendRequest;
            case WRITING_GRADED -> writingFeedback;
            case NEW_CONTENT -> newContent;
            case FRIEND_OVERTAKE -> friendOvertake;
            case BADGE_EARNED, LEVEL_COMPLETED -> true;
        };
    }

    /** Áp các trường khác null của bản vá. */
    public NotificationPreferences patched(Patch p) {
        return new NotificationPreferences(
                p.masterEnabled() != null ? p.masterEnabled() : masterEnabled,
                p.dailyReminder() != null ? p.dailyReminder() : dailyReminder,
                p.remindTime() != null ? p.remindTime() : remindTime,
                p.streakAtRisk() != null ? p.streakAtRisk() : streakAtRisk,
                p.newContent() != null ? p.newContent() : newContent,
                p.friendRequest() != null ? p.friendRequest() : friendRequest,
                p.friendOvertake() != null ? p.friendOvertake() : friendOvertake,
                p.writingFeedback() != null ? p.writingFeedback() : writingFeedback);
    }

    public record Patch(Boolean masterEnabled, Boolean dailyReminder, LocalTime remindTime, Boolean streakAtRisk,
            Boolean newContent, Boolean friendRequest, Boolean friendOvertake, Boolean writingFeedback) {
    }
}
