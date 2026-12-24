package com.pela.identity.adapter.out.persistence;

import com.pela.identity.application.port.out.AccountProfilePort;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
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

    @Override
    public void setCefrLevel(UUID userId, String cefrLevel) {
        jdbc.update("UPDATE users SET cefr_level = ? WHERE user_id = ?", cefrLevel, userId);
    }

    @Override
    public String replaceAvatar(UUID userId, String avatarPath) {
        // Một câu lệnh: đọc giá trị cũ và ghi giá trị mới trong cùng dòng bị khoá
        List<String> previous = jdbc.query("""
                UPDATE users u SET avatar_url = ? FROM (SELECT avatar_url FROM users WHERE user_id = ? FOR UPDATE) old
                WHERE u.user_id = ? RETURNING old.avatar_url
                """, (rs, i) -> rs.getString(1), avatarPath, userId, userId);
        // Tài khoản chưa có ảnh trả null; stream().findFirst() ném NullPointerException với phần tử null (API-84)
        return previous.isEmpty() ? null : previous.getFirst();
    }

    @Override
    public boolean markPendingDeletion(UUID userId, Instant requestedAt) {
        return jdbc.update("""
                UPDATE users SET status = 'pending_deletion', deletion_requested_at = ?
                WHERE user_id = ? AND status IN ('active', 'unverified')
                """, Timestamp.from(requestedAt), userId) > 0;
    }

    @Override
    public List<DeletionDue> findDeletionDue(Instant cutoff, int limit) {
        return jdbc.query("""
                SELECT user_id, avatar_url FROM users
                WHERE status = 'pending_deletion' AND deletion_requested_at <= ?
                ORDER BY deletion_requested_at LIMIT ?
                """, (rs, i) -> new DeletionDue(rs.getObject(1, UUID.class), rs.getString(2)),
                Timestamp.from(cutoff), limit);
    }

    @Override
    public void deleteProfile(UUID userId) {
        jdbc.update("DELETE FROM users WHERE user_id = ? AND status = 'pending_deletion'", userId);
    }

    private static Instant instant(Timestamp value) {
        return value == null ? null : value.toInstant();
    }

    @Override
    public boolean hasPasswordIdentity(UUID userId) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM auth.identities WHERE user_id = ? AND provider = 'email')",
                Boolean.class, userId));
    }
}
