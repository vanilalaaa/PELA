package com.pela.notification.adapter.out.persistence;

import com.pela.notification.application.port.out.DevicePort;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcDeviceAdapter implements DevicePort {

    private final JdbcTemplate jdbc;

    public JdbcDeviceAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void upsert(String deviceId, UUID userId, String platform, String pushToken, Instant at) {
        jdbc.update("""
                INSERT INTO user_device (device_id, user_id, platform, push_token, last_seen_at) VALUES (?, ?, ?, ?, ?)
                ON CONFLICT (device_id) DO UPDATE SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform,
                    push_token = EXCLUDED.push_token, last_seen_at = EXCLUDED.last_seen_at
                """, deviceId, userId, platform, pushToken, Timestamp.from(at));
    }

    @Override
    public void delete(String deviceId, UUID userId) {
        jdbc.update("DELETE FROM user_device WHERE device_id = ? AND user_id = ?", deviceId, userId);
    }

    @Override
    public List<String> pushTokens(UUID userId) {
        return jdbc.queryForList("SELECT push_token FROM user_device WHERE user_id = ? AND platform = 'android'"
                + " AND push_token IS NOT NULL", String.class, userId);
    }

    @Override
    public void clearToken(String pushToken) {
        jdbc.update("UPDATE user_device SET push_token = NULL WHERE push_token = ?", pushToken);
    }
}
