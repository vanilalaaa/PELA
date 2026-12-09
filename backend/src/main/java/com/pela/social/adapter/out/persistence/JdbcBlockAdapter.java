package com.pela.social.adapter.out.persistence;

import com.pela.social.application.port.out.BlockPort;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcBlockAdapter implements BlockPort {

    private final JdbcTemplate jdbc;

    public JdbcBlockAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void block(UUID blockerId, UUID blockedId, Instant at) {
        jdbc.update("""
                INSERT INTO user_block (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)
                ON CONFLICT (blocker_id, blocked_id) DO NOTHING
                """, blockerId, blockedId, Timestamp.from(at));
    }

    @Override
    public void unblock(UUID blockerId, UUID blockedId) {
        jdbc.update("DELETE FROM user_block WHERE blocker_id = ? AND blocked_id = ?", blockerId, blockedId);
    }

    @Override
    public List<BlockEntry> blockedBy(UUID blockerId) {
        return jdbc.query("""
                SELECT blocked_id, created_at FROM user_block WHERE blocker_id = ? ORDER BY created_at DESC, blocked_id
                """, (rs, i) -> new BlockEntry(rs.getObject("blocked_id", UUID.class),
                rs.getTimestamp("created_at").toInstant()), blockerId);
    }
}
