package com.pela.notification.application.port.in;

import java.util.UUID;

/** UC-27, SI-4: đăng ký push token của thiết bị; huỷ khi đăng xuất. */
public interface DeviceUseCase {

    /** 422 VALIDATION_FAILED khi deviceId/platform/pushToken sai. */
    void register(UUID userId, String deviceId, String platform, String pushToken);

    void unregister(UUID userId, String deviceId);
}
