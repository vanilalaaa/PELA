package com.pela.roadmap.adapter.out.persistence;

import com.pela.roadmap.application.port.out.LevelProgressPort;
import com.pela.shared.domain.CefrLevel;
import java.util.EnumMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcLevelProgressAdapter implements LevelProgressPort {

    private final JdbcTemplate jdbc;

    public JdbcLevelProgressAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Map<CefrLevel, String> statuses(UUID userId) {
        Map<CefrLevel, String> result = new EnumMap<>(CefrLevel.class);
        jdbc.query("SELECT cefr_level, status FROM level_progress WHERE user_id = ?",
                rs -> {
                    result.put(CefrLevel.of(rs.getString(1)), rs.getString(2));
                }, userId);
        return result;
    }

    @Override
    public void save(UUID userId, Map<CefrLevel, String> statuses) {
        jdbc.batchUpdate("""
                INSERT INTO level_progress (user_id, cefr_level, status) VALUES (?, ?, ?)
                ON CONFLICT (user_id, cefr_level) DO UPDATE SET status = EXCLUDED.status
                """, statuses.entrySet().stream().map(e -> new Object[] {
                        userId, e.getKey().name(), e.getValue()})
                        .toList());
    }
}
