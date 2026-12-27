package com.pela.notification.application.port.out;

import java.util.List;
import java.util.Map;

/**
 * Gửi push FCM tới thiết bị Android (SI-4, ADR 0009). Chưa cấu hình Firebase thì chỉ ghi log. Việc gửi có thể chạy nền:
 * trả về không có nghĩa là thiết bị đã nhận.
 */
public interface PushPort {

    void send(PushMessage message);

    /**
     * {@code data}: loại, id và {@code actorName} - tên người gây ra tại lúc gửi (ADR 0009). Client dựng câu theo ngôn
     * ngữ của thiết bị. Không ghi log {@code data}.
     */
    record PushMessage(List<String> tokens, String type, Map<String, String> data) {
    }
}
