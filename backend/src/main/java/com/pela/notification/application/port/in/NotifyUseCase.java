package com.pela.notification.application.port.in;

import com.pela.notification.domain.NotificationType;
import java.util.Map;
import java.util.UUID;

/**
 * Thông báo sự kiện: luôn ghi vào hộp thư; cài đặt của người nhận chỉ quyết định push (UC-27 A1, ADR 0009). Lỗi push
 * không làm hỏng thao tác gọi. Loại chỉ có push (nhắc học) không đi qua đây.
 */
public interface NotifyUseCase {

    /**
     * @param payload chỉ id và số liệu, không có PII
     * @param dedupeKey null = không chống trùng
     * @return true nếu đã tạo thông báo
     */
    boolean notify(UUID userId, NotificationType type, Map<String, Object> payload, String dedupeKey);
}
