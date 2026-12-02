package com.pela.identity.adapter.out.persistence;

import com.pela.identity.application.port.out.AccountProfilePort;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcAccountProfileAdapter implements AccountProfilePort {

    private final JdbcTemplate jdbc;

    public JdbcAccountProfileAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public ProfileChangeTimes changeTimes(UUID userId) {
        return jdbc.query("SELECT full_name_changed_at, username_changed_at FROM users WHERE user_id = ?",
                (rs, i) -> new ProfileChangeTimes(instant(rs.getTimestamp(1)), instant(rs.getTimestamp(2))), userId)
                .stream().findFirst().orElse(new ProfileChangeTimes(null, null));
    }

    @Override
    public void updateFullName(UUID userId, String fullName, Instant changedAt) {
        jdbc.update("UPDATE users SET full_name = ?, full_name_changed_at = ? WHERE user_id = ?",
                fullName, Timestamp.from(changedAt), userId);
    }

    @Override
    public boolean updateUsername(UUID userId, String username, Instant changedAt) {
        try {
            jdbc.update("UPDATE users SET username = ?, username_changed_at = ? WHERE user_id = ?",
                    username, Timestamp.from(changedAt), userId);
            return true;
        } catch (DuplicateKeyException ex) {
            return false;
        }
    }

    private static Instant instant(Timestamp value) {
        return value == null ? null : value.toInstant();
    }
}
