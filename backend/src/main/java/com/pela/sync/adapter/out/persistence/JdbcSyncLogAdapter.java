package com.pela.sync.adapter.out.persistence;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.sync.application.port.out.SyncLogPort;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcSyncLogAdapter implements SyncLogPort {

    private static final ObjectMapper JSON = new ObjectMapper();

    private final JdbcTemplate jdbc;

    public JdbcSyncLogAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void start(UUID syncId, UUID userId, String deviceId, Instant startedAt, int received, boolean hasMore) {
        jdbc.update("""
                INSERT INTO sync_log (sync_id, user_id, device_id, sync_started_at, records_received, has_more, status)
                VALUES (?, ?, ?, ?, ?, ?, 'failed')
                """, syncId, userId, deviceId, Timestamp.from(startedAt), received, hasMore);
    }

    @Override
    public void finish(UUID syncId, String status, int synced, Instant completedAt, List<StreakExclusion> exclusions) {
        jdbc.update("""
                UPDATE sync_log SET status = ?, records_synced = ?, sync_completed_at = ?, streak_exclusions = ?::jsonb
                WHERE sync_id = ?
                """, status, synced, Timestamp.from(completedAt), json(exclusions), syncId);
    }

    @Override
    public Optional<Instant> lastDrainedAt(UUID userId, String deviceId) {
        return jdbc.query("""
                SELECT sync_started_at FROM sync_log
                WHERE user_id = ? AND device_id = ? AND status = 'success' AND NOT has_more
                ORDER BY sync_started_at DESC LIMIT 1
                """, (rs, i) -> rs.getTimestamp(1).toInstant(), userId, deviceId).stream().findFirst();
    }

    @Override
    public int deleteBefore(Instant cutoff) {
        return jdbc.update("DELETE FROM sync_log WHERE sync_started_at < ?", Timestamp.from(cutoff));
    }

    private static String json(List<StreakExclusion> exclusions) {
        try {
            return JSON.writeValueAsString(exclusions.stream().map(e -> Map.of("sessionId", e.sessionId().toString(),
                    "completedAt", e.completedAt().toString(), "baseline", e.baseline().toString())).toList());
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }
}
