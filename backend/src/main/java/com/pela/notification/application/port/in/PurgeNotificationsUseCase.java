package com.pela.notification.application.port.in;

/** DI-6: xoá thông báo trong app cũ hơn {@code notification.retention_days} ngày, đã đọc hay chưa. */
public interface PurgeNotificationsUseCase {

    /** @return số thông báo đã xoá */
    int purgeExpired();
}
