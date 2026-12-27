package com.pela.notification.domain;

import java.util.Locale;

/** Loại thông báo; nội dung hiển thị do client dịch theo loại (i18n). */
public enum NotificationType {
    DAILY_REMINDER, STREAK_AT_RISK, FRIEND_REQUEST,
    /** Người nhận lời mời đã chấp nhận; báo cho người gửi lời mời. */
    FRIEND_ACCEPTED, WRITING_GRADED, NEW_CONTENT, FRIEND_OVERTAKE, BADGE_EARNED,
    /** K6: hoàn thành một cấp CEFR (payload {level, nextLevel | null}). */
    LEVEL_COMPLETED;

    /** Chỉ có push, không ghi vào hộp thư (ADR 0009). */
    public boolean pushOnly() {
        return this == DAILY_REMINDER || this == STREAK_AT_RISK;
    }

    public String code() {
        return name().toLowerCase(Locale.ROOT);
    }
}
