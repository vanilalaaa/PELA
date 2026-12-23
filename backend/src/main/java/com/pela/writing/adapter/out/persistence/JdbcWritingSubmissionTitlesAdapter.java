package com.pela.writing.adapter.out.persistence;

import com.pela.writing.application.port.out.WritingSubmissionTitlesPort;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcWritingSubmissionTitlesAdapter implements WritingSubmissionTitlesPort {

    private final NamedParameterJdbcTemplate jdbc;

    public JdbcWritingSubmissionTitlesAdapter(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Map<UUID, String> titles(Collection<UUID> ids) {
        Map<UUID, String> found = new HashMap<>();
        RowCallbackHandler add = rs -> found.put(rs.getObject(1, UUID.class), rs.getString(2));
        jdbc.query("""
                SELECT submission_id, COALESCE(prompt_text, title)
                FROM writing_submission
                WHERE submission_id IN (:ids) AND COALESCE(prompt_text, title) IS NOT NULL
                """, new MapSqlParameterSource("ids", ids), add);
        return found;
    }
}
