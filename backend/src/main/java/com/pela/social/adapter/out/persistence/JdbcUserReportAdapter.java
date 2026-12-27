package com.pela.social.adapter.out.persistence;

import com.pela.social.application.port.out.UserReportPort;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.List;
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

    private static final String ADMIN_COLUMNS = """
            report_id, reporter_id, target_id, reason, note, status, action, ban_days, resolved_by, resolved_at,
            created_at""";

    private static final String FILTER = " " + """
             WHERE (status <> 'open') = ? AND (CAST(? AS text) IS NULL OR reason = ?)
               AND (CAST(? AS timestamptz) IS NULL OR created_at >= ?)
               AND (CAST(? AS timestamptz) IS NULL OR created_at < ?)""";

    private static Object[] filterArgs(ReportFilter f, Object... extra) {
        Timestamp from = f.from() == null ? null : Timestamp.from(f.from());
        Timestamp to = f.to() == null ? null : Timestamp.from(f.to());
        Object[] base = {f.closed(), f.reason(), f.reason(), from, from, to, to};
        Object[] out = java.util.Arrays.copyOf(base, base.length + extra.length);
        System.arraycopy(extra, 0, out, base.length, extra.length);
        return out;
    }

    @Override
    public List<AdminRow> page(ReportFilter filter, int offset, int limit) {
        return jdbc.query("SELECT " + ADMIN_COLUMNS + " FROM user_report" + FILTER
                + " ORDER BY created_at " + (filter.ascending() ? "ASC" : "DESC") + ", report_id OFFSET ? LIMIT ?",
                JdbcUserReportAdapter::mapRow, filterArgs(filter, offset, limit));
    }

    @Override
    public long count(ReportFilter filter) {
        Long n = jdbc.queryForObject("SELECT count(*) FROM user_report" + FILTER, Long.class, filterArgs(filter));
        return n == null ? 0 : n;
    }

    @Override
    public java.util.Map<String, Long> countByStatus() {
        java.util.Map<String, Long> out = new java.util.LinkedHashMap<>();
        out.put("open", 0L);
        out.put("closed", 0L);
        jdbc.query("SELECT CASE WHEN status = 'open' THEN 'open' ELSE 'closed' END AS s, count(*) AS n"
                + " FROM user_report GROUP BY 1", rs -> {
                    out.put(rs.getString("s"), rs.getLong("n"));
                });
        return out;
    }

    @Override
    public long countAbout(UUID targetId) {
        Long n = jdbc.queryForObject("SELECT count(*) FROM user_report WHERE target_id = ?", Long.class, targetId);
        return n == null ? 0 : n;
    }

    @Override
    public List<AdminRow> byReporter(UUID reporterId, int limit) {
        return jdbc.query("SELECT " + ADMIN_COLUMNS + " FROM user_report WHERE reporter_id = ?"
                + " ORDER BY created_at DESC LIMIT ?", JdbcUserReportAdapter::mapRow, reporterId, limit);
    }

    @Override
    public long countByReporter(UUID reporterId) {
        Long n = jdbc.queryForObject("SELECT count(*) FROM user_report WHERE reporter_id = ?", Long.class,
                reporterId);
        return n == null ? 0 : n;
    }

    @Override
    public Optional<AdminRow> findRow(UUID reportId) {
        return jdbc.query("SELECT " + ADMIN_COLUMNS + " FROM user_report WHERE report_id = ?",
                JdbcUserReportAdapter::mapRow, reportId).stream().findFirst();
    }

    @Override
    public List<AdminRow> aboutTarget(UUID targetId, int limit) {
        return jdbc.query("SELECT " + ADMIN_COLUMNS + " FROM user_report WHERE target_id = ?"
                + " ORDER BY created_at DESC LIMIT ?", JdbcUserReportAdapter::mapRow, targetId, limit);
    }

    @Override
    public int openCountAbout(UUID targetId) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM user_report WHERE target_id = ? AND status = 'open'",
                Integer.class, targetId);
        return n == null ? 0 : n;
    }

    @Override
    public List<UUID> actionAllOpenAbout(UUID targetId, String action, Integer banDays, UUID adminId, Instant at) {
        return jdbc.queryForList("""
                UPDATE user_report SET status = 'actioned', action = ?, ban_days = ?, resolved_by = ?, resolved_at = ?
                WHERE target_id = ? AND status = 'open' RETURNING report_id
                """, UUID.class, action, banDays, adminId, Timestamp.from(at), targetId);
    }

    @Override
    public boolean dismiss(UUID reportId, UUID adminId, Instant at) {
        return jdbc.update("""
                UPDATE user_report SET status = 'dismissed', resolved_by = ?, resolved_at = ?
                WHERE report_id = ? AND status = 'open'
                """, adminId, Timestamp.from(at), reportId) == 1;
    }

    @Override
    public int deleteClosedBefore(Instant before) {
        return jdbc.update("DELETE FROM user_report WHERE status <> 'open' AND resolved_at < ?", Timestamp.from(before));
    }

    @Override
    public java.util.Map<UUID, UUID> targets(java.util.Collection<UUID> reportIds) {
        java.util.Map<UUID, UUID> targets = new java.util.HashMap<>();
        jdbc.query("SELECT report_id, target_id FROM user_report WHERE report_id = ANY (?)",
                ps -> ps.setArray(1, ps.getConnection().createArrayOf("uuid", reportIds.toArray())),
                rs -> {
                    targets.put(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class));
                });
        return targets;
    }

    private static AdminRow mapRow(ResultSet rs, int i) throws SQLException {
        Timestamp resolved = rs.getTimestamp("resolved_at");
        Object days = rs.getObject("ban_days");
        return new AdminRow(rs.getObject("report_id", UUID.class), rs.getObject("reporter_id", UUID.class),
                rs.getObject("target_id", UUID.class), rs.getString("reason"), rs.getString("note"),
                rs.getString("status"), rs.getString("action"), days == null ? null : ((Number) days).intValue(),
                rs.getObject("resolved_by", UUID.class), resolved == null ? null : resolved.toInstant(),
                rs.getTimestamp("created_at").toInstant());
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
