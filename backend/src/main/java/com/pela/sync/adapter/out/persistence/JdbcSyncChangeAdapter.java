package com.pela.sync.adapter.out.persistence;

import com.pela.sync.application.port.out.SyncChangePort;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcSyncChangeAdapter implements SyncChangePort {

    private final JdbcTemplate jdbc;

    public JdbcSyncChangeAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public String horizon() {
        return jdbc.queryForObject("SELECT pg_snapshot_xmin(pg_current_snapshot())::text", String.class);
    }

    @Override
    public boolean isAhead(String xid) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT CAST(CAST(? AS text) AS xid8) > pg_snapshot_xmax(pg_current_snapshot())", Boolean.class, xid));
    }

    @Override
    public List<Tombstone> tombstones(UUID userId, String sinceXid, String afterKey, int limit) {
        return jdbc.query("""
                SELECT entity || ':' || entity_id AS k, entity, entity_id FROM sync_tombstone
                WHERE (user_id IS NULL OR user_id = ?) AND sync_xid >= CAST(CAST(? AS text) AS xid8)
                  AND (entity || ':' || entity_id) COLLATE "C" > ?
                ORDER BY (entity || ':' || entity_id) COLLATE "C" LIMIT ?
                """, (rs, i) -> new Tombstone(rs.getString(1), rs.getString(2), rs.getString(3)), userId, sinceXid,
                afterKey, limit);
    }

    @Override
    public int deleteTombstonesBefore(Instant cutoff) {
        return jdbc.update("DELETE FROM sync_tombstone WHERE deleted_at < ?", Timestamp.from(cutoff));
    }
}
