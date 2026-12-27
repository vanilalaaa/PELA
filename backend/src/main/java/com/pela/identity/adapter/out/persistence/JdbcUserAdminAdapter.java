package com.pela.identity.adapter.out.persistence;

import com.pela.identity.application.port.in.UserAdministrationUseCase.UserQuery;
import com.pela.identity.application.port.in.UserAdministrationUseCase.UserRow;
import com.pela.identity.application.port.out.UserAdminPort;
import com.pela.shared.domain.text.SearchText;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcUserAdminAdapter implements UserAdminPort {

    private static final String COLUMNS = """
            user_id, full_name, email, username, avatar_url, role, status, cefr_level, created_at, suspended_until,
            suspend_reason, deletion_requested_at""";
    private static final String NAME_MATCH = """
            (position(:q IN lower(translate(full_name, :from, :to))) > 0 OR position(:q IN lower(email)) > 0
             OR position(:q IN coalesce(username, '')) > 0)""";

    private final NamedParameterJdbcTemplate named;

    public JdbcUserAdminAdapter(NamedParameterJdbcTemplate named) {
        this.named = named;
    }

    @Override
    public List<UserRow> searchLearners(UserQuery query, String normalizedQ, int offset) {
        MapSqlParameterSource p = filters(query, normalizedQ).addValue("offset", offset).addValue("limit", query.limit());
        return named.query("SELECT " + COLUMNS + " FROM users WHERE " + where(query, normalizedQ)
                + " ORDER BY " + orderBy(query) + ", user_id OFFSET :offset LIMIT :limit", p, JdbcUserAdminAdapter::map);
    }

    @Override
    public long countLearners(UserQuery query, String normalizedQ) {
        Long n = named.queryForObject("SELECT count(*) FROM users WHERE " + where(query, normalizedQ),
                filters(query, normalizedQ), Long.class);
        return n == null ? 0 : n;
    }

    @Override
    public Map<String, Long> learnerStatusCounts() {
        Map<String, Long> out = new LinkedHashMap<>();
        out.put("active", 0L);
        out.put("suspended", 0L);
        out.put("pending_deletion", 0L);
        named.getJdbcTemplate().query("""
                SELECT status, count(*) AS n FROM users
                WHERE role = 'learner' AND status IN ('active', 'suspended', 'pending_deletion') GROUP BY status
                """, rs -> {
                    out.put(rs.getString("status"), rs.getLong("n"));
                });
        return out;
    }

    /** C1b: chỉ ánh xạ cột trong whitelist (UserAdministrationUseCase.SORT_FIELDS), không ghép chuỗi của client. */
    private static String orderBy(UserQuery q) {
        String column = switch (q.sortField() == null ? "createdAt" : q.sortField()) {
            case "fullName" -> "lower(full_name)";
            case "email" -> "lower(email)";
            case "cefrLevel" -> "cefr_level";
            case "status" -> "status";
            default -> "created_at";
        };
        boolean asc = q.sortField() != null && q.sortAscending();
        return column + (asc ? " ASC NULLS LAST" : " DESC NULLS LAST");
    }

    @Override
    public List<UserRow> findByIds(Collection<UUID> userIds) {
        if (userIds.isEmpty()) {
            return List.of();
        }
        return named.query("SELECT " + COLUMNS + " FROM users WHERE user_id IN (:ids)",
                new MapSqlParameterSource("ids", userIds), JdbcUserAdminAdapter::map);
    }

    @Override
    public List<UserRow> admins(String normalizedQ) {
        MapSqlParameterSource p = new MapSqlParameterSource("q", normalizedQ == null ? "" : normalizedQ)
                .addValue("from", SearchText.FROM).addValue("to", SearchText.TO);
        return named.query("SELECT " + COLUMNS + " FROM users WHERE role = 'admin' AND " + NAME_MATCH
                + " ORDER BY full_name, user_id", p, JdbcUserAdminAdapter::map);
    }

    @Override
    public void suspend(Collection<UUID> userIds, Instant until, String reason) {
        named.update("""
                UPDATE users SET status = 'suspended', suspended_until = :until, suspend_reason = :reason
                WHERE user_id IN (:ids)
                """, new MapSqlParameterSource("ids", userIds)
                .addValue("until", until == null ? null : Timestamp.from(until), java.sql.Types.TIMESTAMP)
                .addValue("reason", reason));
    }

    @Override
    public void unsuspend(Collection<UUID> userIds) {
        named.update("""
                UPDATE users SET status = 'active', suspended_until = NULL, suspend_reason = NULL
                WHERE user_id IN (:ids) AND status = 'suspended'
                """, new MapSqlParameterSource("ids", userIds));
    }

    @Override
    public boolean markPendingDeletion(UUID userId, Instant at) {
        return named.update("""
                UPDATE users SET status = 'pending_deletion', deletion_requested_at = :at, suspended_until = NULL,
                    suspend_reason = NULL
                WHERE user_id = :id AND status <> 'pending_deletion'
                """, new MapSqlParameterSource("id", userId).addValue("at", Timestamp.from(at))) > 0;
    }

    @Override
    public long totalLearners() {
        Long n = named.getJdbcTemplate().queryForObject(
                "SELECT count(*) FROM users WHERE role = 'learner' AND status <> 'pending_deletion'", Long.class);
        return n == null ? 0 : n;
    }

    @Override
    public long learnersRegisteredBefore(Instant before) {
        Long n = named.getJdbcTemplate().queryForObject(
                "SELECT count(*) FROM users WHERE role = 'learner' AND status <> 'pending_deletion' AND created_at < ?",
                Long.class, Timestamp.from(before));
        return n == null ? 0 : n;
    }

    @Override
    public Map<LocalDate, Long> newLearnersPerDay(Instant from, Instant to, ZoneId zone) {
        Map<LocalDate, Long> out = new LinkedHashMap<>();
        named.query("""
                SELECT (created_at AT TIME ZONE :zone)::date AS d, count(*) AS n FROM users
                WHERE role = 'learner' AND created_at >= :from AND created_at < :to
                GROUP BY 1 ORDER BY 1
                """, new MapSqlParameterSource("zone", zone.getId()).addValue("from", Timestamp.from(from))
                .addValue("to", Timestamp.from(to)), rs -> {
                    out.put(rs.getDate("d").toLocalDate(), rs.getLong("n"));
                });
        return out;
    }

    @Override
    public Map<String, Long> learnersByLevel() {
        Map<String, Long> out = new LinkedHashMap<>();
        named.getJdbcTemplate().query("""
                SELECT coalesce(cefr_level, 'unassigned') AS cefr_level, count(*) AS n FROM users
                WHERE role = 'learner' AND status IN ('active', 'suspended')
                GROUP BY 1 ORDER BY 1
                """, rs -> {
                    out.put(rs.getString("cefr_level"), rs.getLong("n"));
                });
        return out;
    }

    private static String where(UserQuery q, String normalizedQ) {
        StringBuilder w = new StringBuilder("role = 'learner'");
        if (normalizedQ != null) {
            w.append(" AND ").append(NAME_MATCH);
        }
        if (q.status() != null) {
            w.append(" AND status = :status");
        }
        if (q.cefrLevel() != null) {
            w.append(" AND cefr_level = :level");
        }
        if (q.registeredFrom() != null) {
            w.append(" AND created_at >= :regFrom");
        }
        if (q.registeredTo() != null) {
            w.append(" AND created_at < :regTo");
        }
        return w.toString();
    }

    private static MapSqlParameterSource filters(UserQuery q, String normalizedQ) {
        return new MapSqlParameterSource("q", normalizedQ).addValue("from", SearchText.FROM)
                .addValue("to", SearchText.TO).addValue("status", q.status()).addValue("level", q.cefrLevel())
                .addValue("regFrom", q.registeredFrom() == null ? null : Timestamp.from(q.registeredFrom()),
                        java.sql.Types.TIMESTAMP)
                .addValue("regTo", q.registeredTo() == null ? null : Timestamp.from(q.registeredTo()),
                        java.sql.Types.TIMESTAMP);
    }

    private static UserRow map(ResultSet rs, int i) throws SQLException {
        return new UserRow(rs.getObject("user_id", UUID.class), rs.getString("full_name"), rs.getString("email"),
                rs.getString("username"), rs.getString("avatar_url"), rs.getString("role"), rs.getString("status"),
                rs.getString("cefr_level"), ts(rs, "created_at"), ts(rs, "suspended_until"),
                rs.getString("suspend_reason"), ts(rs, "deletion_requested_at"), null);
    }

    private static Instant ts(ResultSet rs, String col) throws SQLException {
        Timestamp t = rs.getTimestamp(col);
        return t == null ? null : t.toInstant();
    }
}
