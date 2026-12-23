package com.pela.platform.adapter.out.persistence;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.platform.application.port.out.AppFeedbackPort;
import com.fasterxml.jackson.core.type.TypeReference;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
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

    private static final String REPORT_COLUMNS = """
            report_id, user_id, category, message, source, context::text AS context, question_id, clip_id,
            screenshot_path, status, resolution_note, resolved_by, resolved_at, created_at""";

    private static final String FILTER = " " + """
             WHERE (status <> 'open') = ? AND (CAST(? AS text) IS NULL OR category = ?)
               AND (CAST(? AS text) IS NULL OR source = ?)
               AND (CAST(? AS timestamptz) IS NULL OR created_at >= ?)
               AND (CAST(? AS timestamptz) IS NULL OR created_at < ?)""";

    private static Object[] args(ReportFilter f, Object... extra) {
        Timestamp from = f.from() == null ? null : Timestamp.from(f.from());
        Timestamp to = f.to() == null ? null : Timestamp.from(f.to());
        Object[] base = {f.closed(), f.category(), f.category(), f.source(), f.source(), from, from, to, to};
        Object[] out = java.util.Arrays.copyOf(base, base.length + extra.length);
        System.arraycopy(extra, 0, out, base.length, extra.length);
        return out;
    }

    @Override
    public List<ReportRow> pageReports(ReportFilter filter, int offset, int limit) {
        return jdbc.query("SELECT " + REPORT_COLUMNS + " FROM app_report" + FILTER
                + " ORDER BY created_at DESC, report_id OFFSET ? LIMIT ?", this::mapReport, args(filter, offset, limit));
    }

    @Override
    public Map<String, Long> countReportsByStatus() {
        Map<String, Long> out = new LinkedHashMap<>();
        out.put("open", 0L);
        out.put("closed", 0L);
        jdbc.query("SELECT CASE WHEN status = 'open' THEN 'open' ELSE 'closed' END AS s, count(*) AS n"
                + " FROM app_report GROUP BY 1", rs -> {
                    out.put(rs.getString("s"), rs.getLong("n"));
                });
        return out;
    }

    @Override
    public List<ReportRow> closedWithScreenshot(int limit) {
        return jdbc.query("SELECT " + REPORT_COLUMNS + " FROM app_report WHERE status <> 'open'"
                + " AND screenshot_path IS NOT NULL ORDER BY resolved_at LIMIT ?", this::mapReport, limit);
    }

    @Override
    public void clearScreenshot(UUID reportId) {
        jdbc.update("UPDATE app_report SET screenshot_path = NULL WHERE report_id = ?", reportId);
    }

    @Override
    public Map<java.time.LocalDate, TrendPoint> ratingTrend(Instant from, Instant to, java.time.ZoneId zone,
            String unit) {
        String trunc = switch (unit) {
            case "day", "week", "month" -> unit;
            default -> throw new IllegalArgumentException("Unsupported trend unit: " + unit);
        };
        Map<java.time.LocalDate, TrendPoint> out = new LinkedHashMap<>();
        jdbc.query("""
                SELECT date_trunc(?, created_at AT TIME ZONE ?)::date AS p, avg(stars) AS a, count(*) AS n
                FROM app_rating WHERE created_at >= ? AND created_at < ? GROUP BY 1 ORDER BY 1
                """, rs -> {
                    java.time.LocalDate p = rs.getDate("p").toLocalDate();
                    out.put(p, new TrendPoint(p, Math.round(rs.getDouble("a") * 100.0) / 100.0, rs.getLong("n")));
                }, trunc, zone.getId(), Timestamp.from(from), Timestamp.from(to));
        return out;
    }

    @Override
    public long countReports(ReportFilter filter) {
        Long n = jdbc.queryForObject("SELECT count(*) FROM app_report" + FILTER, Long.class, args(filter));
        return n == null ? 0 : n;
    }

    @Override
    public Optional<ReportRow> findReportRow(UUID reportId) {
        return jdbc.query("SELECT " + REPORT_COLUMNS + " FROM app_report WHERE report_id = ?", this::mapReport,
                reportId).stream().findFirst();
    }

    @Override
    public boolean closeReport(UUID reportId, String status, String note, UUID adminId, Instant at) {
        return jdbc.update("""
                UPDATE app_report SET status = ?, resolution_note = ?, resolved_by = ?, resolved_at = ?
                WHERE report_id = ? AND status = 'open'
                """, status, note, adminId, Timestamp.from(at), reportId) == 1;
    }

    @Override
    public List<RatingRow> pageRatings(Integer stars, int offset, int limit) {
        return jdbc.query("""
                SELECT rating_id, user_id, stars, comment, app_version, created_at FROM app_rating
                WHERE (?::int IS NULL OR stars = ?::int)
                ORDER BY created_at DESC, rating_id OFFSET ? LIMIT ?
                """, (rs, i) -> new RatingRow(rs.getObject("rating_id", UUID.class),
                rs.getObject("user_id", UUID.class), rs.getInt("stars"), rs.getString("comment"),
                rs.getString("app_version"), rs.getTimestamp("created_at").toInstant()), stars, stars, offset, limit);
    }

    @Override
    public long countRatings(Integer stars) {
        Long n = jdbc.queryForObject("SELECT count(*) FROM app_rating WHERE (?::int IS NULL OR stars = ?::int)",
                Long.class, stars, stars);
        return n == null ? 0 : n;
    }

    @Override
    public RatingSummary ratingSummary() {
        Map<Integer, Long> dist = new LinkedHashMap<>();
        for (int s = 1; s <= 5; s++) {
            dist.put(s, 0L);
        }
        jdbc.query("SELECT stars, count(*) AS n FROM app_rating GROUP BY stars",
                rs -> {
                    dist.put(rs.getInt("stars"), rs.getLong("n"));
                });
        long count = dist.values().stream().mapToLong(Long::longValue).sum();
        long sum = dist.entrySet().stream().mapToLong(e -> e.getKey() * e.getValue()).sum();
        return new RatingSummary(count == 0 ? 0 : Math.round(sum * 100.0 / count) / 100.0, count, dist);
    }

    private ReportRow mapReport(ResultSet rs, int i) throws SQLException {
        Map<String, Object> context;
        try {
            context = json.readValue(rs.getString("context"), new TypeReference<Map<String, Object>>() {
            });
        } catch (JsonProcessingException ex) {
            context = Map.of();
        }
        Timestamp resolved = rs.getTimestamp("resolved_at");
        return new ReportRow(rs.getObject("report_id", UUID.class), rs.getObject("user_id", UUID.class),
                rs.getString("category"), rs.getString("message"), rs.getString("source"), context,
                rs.getObject("question_id", UUID.class), rs.getObject("clip_id", UUID.class),
                rs.getString("screenshot_path"), rs.getString("status"), rs.getString("resolution_note"),
                rs.getObject("resolved_by", UUID.class), resolved == null ? null : resolved.toInstant(),
                rs.getTimestamp("created_at").toInstant());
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
                    screenshot_path, created_at)
                VALUES (?, ?, ?, ?, ?, ?::jsonb,
                    (SELECT question_id FROM question_bank WHERE question_id = ?),
                    (SELECT clip_id FROM listening_clip WHERE clip_id = ?), ?, ?)
                ON CONFLICT DO NOTHING
                """, r.reportId(), r.userId(), r.category(), r.message(), r.source(), context, r.questionId(),
                r.clipId(), r.screenshotPath(), Timestamp.from(r.createdAt())) == 1;
    }

    @Override
    public int deleteClosedReportsBefore(Instant before) {
        return jdbc.update("""
                DELETE FROM app_report WHERE status <> 'open' AND resolved_at < ? AND screenshot_path IS NULL
                """, Timestamp.from(before));
    }

    @Override
    public void recordScreenshotUpload(String path, Instant signedAt) {
        jdbc.update("INSERT INTO app_report_screenshot_upload (path, signed_at) VALUES (?, ?)", path,
                Timestamp.from(signedAt));
    }

    @Override
    public List<String> screenshotUploadsBefore(Instant before, String afterPath, int limit) {
        return jdbc.queryForList("""
                SELECT path FROM app_report_screenshot_upload WHERE signed_at < ? AND path > ? ORDER BY path LIMIT ?
                """, String.class, Timestamp.from(before), afterPath == null ? "" : afterPath, limit);
    }

    @Override
    public void forgetScreenshotUpload(String path) {
        jdbc.update("DELETE FROM app_report_screenshot_upload WHERE path = ?", path);
    }

    @Override
    public boolean screenshotInUse(String path) {
        return !jdbc.queryForList("SELECT 1 FROM app_report WHERE screenshot_path = ?", Integer.class, path).isEmpty();
    }
}
