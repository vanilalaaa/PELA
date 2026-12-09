package com.pela.social.adapter.out.persistence;

import com.pela.social.application.port.out.UserReportPort;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcUserReportAdapter implements UserReportPort {

    private final JdbcTemplate jdbc;

    public JdbcUserReportAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<StoredReport> findById(UUID reportId) {
        return jdbc.query("SELECT report_id, reporter_id, target_id, status, created_at FROM user_report WHERE report_id = ?",
                (rs, i) -> new StoredReport(rs.getObject("report_id", UUID.class),
                        rs.getObject("reporter_id", UUID.class), rs.getObject("target_id", UUID.class),
                        rs.getString("status"), rs.getTimestamp("created_at").toInstant()), reportId)
                .stream().findFirst();
    }

    @Override
    public boolean hasOpen(UUID reporterId, UUID targetId) {
        Boolean any = jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM user_report WHERE reporter_id = ? AND target_id = ? AND status = 'open')
                """, Boolean.class, reporterId, targetId);
        return Boolean.TRUE.equals(any);
    }

    @Override
    public boolean insert(UUID reportId, UUID reporterId, UUID targetId, String reason, String note,
            Instant createdAt) {
        try {
            return jdbc.update("""
                    INSERT INTO user_report (report_id, reporter_id, target_id, reason, note, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT (report_id) DO NOTHING
                    """, reportId, reporterId, targetId, reason, note, Timestamp.from(createdAt)) == 1;
        } catch (DuplicateKeyException ex) {
            return false;
        }
    }
}
