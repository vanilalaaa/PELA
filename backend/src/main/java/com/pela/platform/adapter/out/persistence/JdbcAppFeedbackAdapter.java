package com.pela.platform.adapter.out.persistence;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.platform.application.port.out.AppFeedbackPort;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcAppFeedbackAdapter implements AppFeedbackPort {

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public JdbcAppFeedbackAdapter(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    @Override
    public void insertRating(UUID ratingId, UUID userId, int stars, String comment, String appVersion, Instant at) {
        jdbc.update("""
                INSERT INTO app_rating (rating_id, user_id, stars, comment, app_version, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """, ratingId, userId, stars, comment, appVersion, Timestamp.from(at));
    }

    @Override
    public Optional<StoredReport> findReport(UUID reportId) {
        return jdbc.query("SELECT report_id, user_id, status, created_at FROM app_report WHERE report_id = ?",
                (rs, i) -> new StoredReport(rs.getObject("report_id", UUID.class), rs.getObject("user_id", UUID.class),
                        rs.getString("status"), rs.getTimestamp("created_at").toInstant()), reportId)
                .stream().findFirst();
    }

    @Override
    public boolean insertReport(NewReport r) {
        String context;
        try {
            context = json.writeValueAsString(r.context());
        } catch (JsonProcessingException ex) {
            throw new IllegalArgumentException("context is not serialisable", ex);
        }
        return jdbc.update("""
                INSERT INTO app_report (report_id, user_id, category, message, source, context, question_id, clip_id,
                    created_at)
                VALUES (?, ?, ?, ?, ?, ?::jsonb,
                    (SELECT question_id FROM question_bank WHERE question_id = ?),
                    (SELECT clip_id FROM listening_clip WHERE clip_id = ?), ?)
                ON CONFLICT (report_id) DO NOTHING
                """, r.reportId(), r.userId(), r.category(), r.message(), r.source(), context, r.questionId(),
                r.clipId(), Timestamp.from(r.createdAt())) == 1;
    }
}
