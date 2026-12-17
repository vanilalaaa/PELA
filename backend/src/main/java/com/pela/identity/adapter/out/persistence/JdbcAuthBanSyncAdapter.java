package com.pela.identity.adapter.out.persistence;

import com.pela.identity.application.port.out.AuthBanSyncPort;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
class JdbcAuthBanSyncAdapter implements AuthBanSyncPort {

    private final JdbcTemplate jdbc;

    JdbcAuthBanSyncAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void markPending(UUID userId, String action, Instant bannedUntil, Instant nextAttemptAt) {
        jdbc.update("""
                INSERT INTO auth_ban_sync (user_id, action, banned_until, attempts, next_attempt_at)
                VALUES (?, ?, ?, 0, ?)
                ON CONFLICT (user_id) DO UPDATE SET action = EXCLUDED.action, banned_until = EXCLUDED.banned_until,
                    attempts = 0, next_attempt_at = EXCLUDED.next_attempt_at
                """, ps -> {
            ps.setObject(1, userId);
            ps.setString(2, action);
            if (bannedUntil == null) {
                ps.setNull(3, Types.TIMESTAMP);
            } else {
                ps.setTimestamp(3, Timestamp.from(bannedUntil));
            }
            ps.setTimestamp(4, Timestamp.from(nextAttemptAt));
        });
    }

    @Override
    public void clear(UUID userId) {
        jdbc.update("DELETE FROM auth_ban_sync WHERE user_id = ?", userId);
    }

    @Override
    public List<PendingSync> due(Instant now, int limit) {
        return jdbc.query("""
                SELECT user_id, action, banned_until, attempts FROM auth_ban_sync
                WHERE next_attempt_at <= ? ORDER BY next_attempt_at LIMIT ?
                """, (rs, i) -> {
            Timestamp until = rs.getTimestamp("banned_until");
            return new PendingSync(rs.getObject("user_id", UUID.class), rs.getString("action"),
                    until == null ? null : until.toInstant(), rs.getInt("attempts"));
        }, Timestamp.from(now), limit);
    }

    @Override
    public void reschedule(UUID userId, int attempts, Instant nextAttemptAt) {
        jdbc.update("UPDATE auth_ban_sync SET attempts = ?, next_attempt_at = ? WHERE user_id = ?", attempts,
                Timestamp.from(nextAttemptAt), userId);
    }

    @Override
    public long count() {
        Long n = jdbc.queryForObject("SELECT count(*) FROM auth_ban_sync", Long.class);
        return n == null ? 0 : n;
    }
}
