package com.pela.notification.application.port.out;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface DevicePort {

    /** Thiết bị đổi chủ (đăng nhập tài khoản khác) thì gán lại cho người mới. */
    void upsert(String deviceId, UUID userId, String platform, String pushToken, Instant at);

    void delete(String deviceId, UUID userId);

    List<String> pushTokens(UUID userId);
}
