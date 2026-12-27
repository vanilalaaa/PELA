package com.pela.identity.adapter.out.persistence;

import com.pela.identity.application.port.out.ReauthStorePort;
import java.sql.ResultSet;
import java.sql.SQLException;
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
                JdbcReauthStoreAdapter::otp, userId, purpose).stream().findFirst();
    }

    private static PendingOtp otp(ResultSet rs, int row) throws SQLException {
        return new PendingOtp(rs.getString("code_hash"), rs.getInt("attempts"),
                rs.getTimestamp("sent_at").toInstant(), rs.getTimestamp("expires_at").toInstant());
    }

    @Override
    public boolean saveOtp(UUID userId, String purpose, String codeHash, Instant sentAt, Instant expiresAt,
            Instant resendAllowedBefore) {
        return jdbc.update("""
                INSERT INTO reauth_otp (user_id, purpose, code_hash, attempts, sent_at, expires_at)
                VALUES (?, ?, ?, 0, ?, ?)
                ON CONFLICT (user_id, purpose) DO UPDATE
                   SET code_hash = EXCLUDED.code_hash, attempts = 0, sent_at = EXCLUDED.sent_at,
                       expires_at = EXCLUDED.expires_at
                 WHERE reauth_otp.sent_at <= ?
                """, userId, purpose, codeHash, Timestamp.from(sentAt), Timestamp.from(expiresAt),
                Timestamp.from(resendAllowedBefore)) == 1;
    }

    @Override
    public Optional<PendingOtp> claimOtpAttempt(UUID userId, String purpose, int maxAttempts, Instant now) {
        return jdbc.query("""
                UPDATE reauth_otp SET attempts = attempts + 1
                 WHERE user_id = ? AND purpose = ? AND attempts < ? AND expires_at > ?
                RETURNING code_hash, attempts, sent_at, expires_at
                """, JdbcReauthStoreAdapter::otp, userId, purpose, maxAttempts, Timestamp.from(now))
                .stream().findFirst();
    }

    @Override
    public boolean consumeOtp(UUID userId, String purpose, String codeHash) {
        return jdbc.update("DELETE FROM reauth_otp WHERE user_id = ? AND purpose = ? AND code_hash = ?", userId,
                purpose, codeHash) == 1;
    }

    @Override
    public void deleteOtp(UUID userId, String purpose) {
        jdbc.update("DELETE FROM reauth_otp WHERE user_id = ? AND purpose = ?", userId, purpose);
    }
}
