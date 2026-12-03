package com.pela.notification.application.port.out;

import java.util.List;
import java.util.Map;

/** Gửi push FCM/APNs (SI-4). Adapter thật cần cấu hình Firebase; hiện có adapter ghi log. */
public interface PushPort {

    void send(PushMessage message);

    /** {@code data}: chỉ id và loại, không chứa PII; client dựng nội dung theo loại. */
    record PushMessage(List<String> tokens, String type, Map<String, String> data) {
    }
}
