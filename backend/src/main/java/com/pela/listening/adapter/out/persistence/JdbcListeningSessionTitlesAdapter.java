package com.pela.listening.adapter.out.persistence;

import com.pela.listening.application.port.out.ListeningSessionTitlesPort;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcListeningSessionTitlesAdapter implements ListeningSessionTitlesPort {

    private final NamedParameterJdbcTemplate jdbc;

    public JdbcListeningSessionTitlesAdapter(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Map<UUID, String> titles(Collection<UUID> ids) {
        Map<UUID, String> found = new HashMap<>();
        RowCallbackHandler add = rs -> found.put(rs.getObject(1, UUID.class), rs.getString(2));
        jdbc.query("""
                SELECT s.session_id, c.title
                FROM listening_session s JOIN listening_clip c ON c.clip_id = s.clip_id
                WHERE s.session_id IN (:ids)
                """, new MapSqlParameterSource("ids", ids), add);
        return found;
    }
}
