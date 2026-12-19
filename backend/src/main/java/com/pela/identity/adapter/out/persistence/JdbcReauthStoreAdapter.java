package com.pela.identity.adapter.out.persistence;

import com.pela.identity.application.port.out.ReauthStorePort;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
class JdbcReauthStoreAdapter implements ReauthStorePort {

    private final JdbcTemplate jdbc;

    JdbcReauthStoreAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void saveToken(UUID userId, String purpose, String tokenHash, Instant expiresAt, Instant now) {
        jdbc.update("DELETE FROM reauth_token WHERE user_id = ? AND (used_at IS NOT NULL OR expires_at <= ?)",
                userId, Timestamp.from(now));
        jdbc.update("INSERT INTO reauth_token (token_hash, user_id, purpose, expires_at) VALUES (?, ?, ?, ?)",
                tokenHash, userId, purpose, Timestamp.from(expiresAt));
    }

    @Override
    public boolean consumeToken(UUID userId, String purpose, String tokenHash, Instant now) {
        return jdbc.update("""
                UPDATE reauth_token SET used_at = ?
                 WHERE token_hash = ? AND user_id = ? AND purpose = ? AND used_at IS NULL AND expires_at > ?
                """, Timestamp.from(now), tokenHash, userId, purpose, Timestamp.from(now)) == 1;
    }

    @Override
    public Optional<PendingOtp> findOtp(UUID userId, String purpose) {
        return jdbc.query("SELECT code_hash, attempts, sent_at, expires_at FROM reauth_otp WHERE user_id = ? AND purpose = ?",
                (rs, i) -> new PendingOtp(rs.getString("code_hash"), rs.getInt("attempts"),
                        rs.getTimestamp("sent_at").toInstant(), rs.getTimestamp("expires_at").toInstant()),
                userId, purpose).stream().findFirst();
    }

    @Override
    public void saveOtp(UUID userId, String purpose, String codeHash, Instant sentAt, Instant expiresAt) {
        jdbc.update("""
                INSERT INTO reauth_otp (user_id, purpose, code_hash, attempts, sent_at, expires_at)
                VALUES (?, ?, ?, 0, ?, ?)
                ON CONFLICT (user_id, purpose) DO UPDATE
                   SET code_hash = EXCLUDED.code_hash, attempts = 0, sent_at = EXCLUDED.sent_at,
                       expires_at = EXCLUDED.expires_at
                """, userId, purpose, codeHash, Timestamp.from(sentAt), Timestamp.from(expiresAt));
    }

    @Override
    public int incrementOtpAttempts(UUID userId, String purpose) {
        return jdbc.query("UPDATE reauth_otp SET attempts = attempts + 1 WHERE user_id = ? AND purpose = ? RETURNING attempts",
                (rs, i) -> rs.getInt(1), userId, purpose).stream().findFirst().orElse(Integer.MAX_VALUE);
    }

    @Override
    public void deleteOtp(UUID userId, String purpose) {
        jdbc.update("DELETE FROM reauth_otp WHERE user_id = ? AND purpose = ?", userId, purpose);
    }
}
