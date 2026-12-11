package com.pela.notification.domain;

import java.util.Locale;

/** Loại thông báo; nội dung hiển thị do client dịch theo loại (i18n). */
public enum NotificationType {
    DAILY_REMINDER, STREAK_AT_RISK, FRIEND_REQUEST, WRITING_GRADED, NEW_CONTENT, FRIEND_OVERTAKE, BADGE_EARNED,
    /** K6: hoàn thành một cấp CEFR (payload {level, nextLevel | null}). */
    LEVEL_COMPLETED;

    public String code() {
        return name().toLowerCase(Locale.ROOT);
    }
}
