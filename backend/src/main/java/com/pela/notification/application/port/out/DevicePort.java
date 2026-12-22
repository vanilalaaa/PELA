package com.pela.notification.application.port.out;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface DevicePort {

    /** Thiết bị đổi chủ (đăng nhập tài khoản khác) thì gán lại cho người mới. */
    void upsert(String deviceId, UUID userId, String platform, String pushToken, Instant at);

    void delete(String deviceId, UUID userId);

    /** Token của thiết bị Android; APNs ngoài phạm vi nên thiết bị iOS chưa nhận push (ADR 0009). */
    List<String> pushTokens(UUID userId);

    /** Xoá token không còn hợp lệ; thiết bị vẫn đăng ký và có thể gửi token mới. */
    void clearToken(String pushToken);
}
