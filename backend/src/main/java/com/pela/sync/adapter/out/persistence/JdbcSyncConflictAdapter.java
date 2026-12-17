package com.pela.sync.adapter.out.persistence;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.sync.application.port.out.SyncConflictPort;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcSyncConflictAdapter implements SyncConflictPort {

    private static final ObjectMapper JSON = new ObjectMapper();

    private final JdbcTemplate jdbc;

    public JdbcSyncConflictAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void insert(NewConflict c) {
        jdbc.update("""
                INSERT INTO sync_conflict (conflict_id, user_id, entity_type, entity_id, losing_payload, resolved_at,
                                           expires_at)
                VALUES (?, ?, ?, ?, ?::jsonb, ?, ?)
                """, c.conflictId(), c.userId(), c.entityType(), c.entityId(), json(c.losingVersion()),
                Timestamp.from(c.resolvedAt()), Timestamp.from(c.expiresAt()));
    }

    @Override
    public int deleteExpired(Instant now) {
        return jdbc.update("DELETE FROM sync_conflict WHERE expires_at <= ?", Timestamp.from(now));
    }

    private static String json(Map<String, Object> value) {
        try {
            return JSON.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            // Không kèm cause: thông báo của Jackson có thể chứa nội dung bài viết
            throw new IllegalStateException("Cannot serialize losing version");
        }
    }
}
