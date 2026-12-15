package com.pela.notification.domain;

/** Khoá dùng chung trong payload; payload chỉ chứa id và số liệu (K18). */
public final class NotificationPayload {

    /** Id người gây ra thông báo (lời mời kết bạn, bị vượt): dùng để lấy hồ sơ hiện tại và ẩn theo quan hệ chặn. */
    public static final String ACTOR_ID = "fromUserId";

    private NotificationPayload() {
    }
}
