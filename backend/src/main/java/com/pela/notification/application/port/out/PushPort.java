package com.pela.notification.application.port.out;

import java.util.List;
import java.util.Map;

/** Gửi push FCM/APNs (SI-4). Adapter thật cần cấu hình Firebase; hiện có adapter ghi log. */
public interface PushPort {

    void send(PushMessage message);

    /**
     * {@code data}: loại, id và {@code actorName} - tên người gây ra tại lúc gửi (ADR 0009). Client dựng câu theo ngôn
     * ngữ của thiết bị. Không ghi log {@code data}.
     */
    record PushMessage(List<String> tokens, String type, Map<String, String> data) {
    }
}
