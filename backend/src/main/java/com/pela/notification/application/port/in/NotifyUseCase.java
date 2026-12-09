package com.pela.notification.application.port.in;

import com.pela.notification.domain.NotificationType;
import java.util.Map;
import java.util.UUID;

/** Tạo thông báo trong app và gửi push theo cài đặt của người nhận (CI-2). Lỗi push không làm hỏng thao tác gọi. */
public interface NotifyUseCase {

    /**
     * @param payload chỉ id và số liệu, không có PII
     * @param dedupeKey null = không chống trùng
     * @return true nếu đã tạo thông báo
     */
    boolean notify(UUID userId, NotificationType type, Map<String, Object> payload, String dedupeKey);
}
