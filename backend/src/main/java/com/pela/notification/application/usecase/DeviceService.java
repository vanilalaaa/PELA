package com.pela.notification.application.usecase;

import com.pela.notification.application.port.in.DeviceUseCase;
import com.pela.notification.application.port.out.DevicePort;
import com.pela.shared.application.port.out.ClockPort;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class DeviceService implements DeviceUseCase {

    /** Giới hạn theo cột user_device (device_id varchar(100), push_token varchar(512)). */
    static final int DEVICE_ID_MAX = 100;
    static final int TOKEN_MAX = 512;
    static final Set<String> PLATFORMS = Set.of("android", "ios");

    private final DevicePort devices;
    private final ClockPort clock;

    public DeviceService(DevicePort devices, ClockPort clock) {
        this.devices = devices;
        this.clock = clock;
    }

    @Override
    public void register(UUID userId, String deviceId, String platform, String pushToken) {
        if (deviceId == null || deviceId.isBlank() || deviceId.length() > DEVICE_ID_MAX) {
            throw NotificationErrors.invalid("deviceId", "deviceId must be 1.." + DEVICE_ID_MAX + " characters");
        }
        if (platform == null || !PLATFORMS.contains(platform)) {
            throw NotificationErrors.invalid("platform", "platform must be android or ios");
        }
        String token = pushToken == null || pushToken.isBlank() ? null : pushToken.trim();
        if (token != null && token.length() > TOKEN_MAX) {
            throw NotificationErrors.invalid("pushToken", "pushToken is too long");
        }
        devices.upsert(deviceId, userId, platform, token, clock.now());
    }

    @Override
    public void unregister(UUID userId, String deviceId) {
        devices.delete(deviceId, userId);
    }
}
