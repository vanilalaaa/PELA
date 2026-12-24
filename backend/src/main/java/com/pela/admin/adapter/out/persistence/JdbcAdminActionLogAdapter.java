package com.pela.admin.adapter.out.persistence;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.admin.application.port.out.AdminActionLogPort;
import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcAdminActionLogAdapter implements AdminActionLogPort {

    private static final String WHERE = """
             WHERE (CAST(:admin AS uuid) IS NULL OR admin_id = :admin)
               AND (:anyAction OR action_type IN (:actions))
               AND (CAST(:from AS timestamptz) IS NULL OR acted_at >= :from)
               AND (CAST(:to AS timestamptz) IS NULL OR acted_at < :to)""";

    private final NamedParameterJdbcTemplate named;
    private final ObjectMapper json;

    public JdbcAdminActionLogAdapter(NamedParameterJdbcTemplate named, ObjectMapper json) {
        this.named = named;
        this.json = json;
    }

    @Override
    public List<Entry> page(Filter filter, int offset, int limit) {
        return named.query("SELECT log_id, admin_id, action_type, target_entity, target_id, detail::text AS detail,"
                + " acted_at FROM admin_action_log " + WHERE + " ORDER BY acted_at DESC, log_id OFFSET :offset LIMIT :limit",
                params(filter).addValue("offset", offset).addValue("limit", limit),
                (rs, i) -> new Entry(rs.getObject("log_id", UUID.class), rs.getObject("admin_id", UUID.class),
                        rs.getString("action_type"), rs.getString("target_entity"), rs.getString("target_id"),
                        read(rs.getString("detail")), rs.getTimestamp("acted_at").toInstant()));
    }

    @Override
    public long count(Filter filter) {
        Long n = named.queryForObject("SELECT count(*) FROM admin_action_log " + WHERE, params(filter), Long.class);
        return n == null ? 0 : n;
    }

    private static MapSqlParameterSource params(Filter f) {
        return new MapSqlParameterSource().addValue("admin", f.adminId(), Types.OTHER)
                .addValue("anyAction", f.actionTypes().isEmpty())
                // IN () không hợp lệ trong SQL: không lọc thì gửi một giá trị không dùng tới
                .addValue("actions", f.actionTypes().isEmpty() ? List.of("") : f.actionTypes())
                .addValue("from", utc(f.from()), Types.TIMESTAMP_WITH_TIMEZONE)
                .addValue("to", utc(f.to()), Types.TIMESTAMP_WITH_TIMEZONE);
    }

    /** Driver PostgreSQL chỉ nhận OffsetDateTime cho TIMESTAMP_WITH_TIMEZONE; truyền Timestamp thì lỗi (API-83). */
    private static OffsetDateTime utc(Instant value) {
        return value == null ? null : value.atOffset(ZoneOffset.UTC);
    }

    private Map<String, Object> read(String raw) {
        if (raw == null) {
            return null;
        }
        try {
            return json.readValue(raw, new TypeReference<Map<String, Object>>() {
            });
        } catch (JsonProcessingException ex) {
            return Map.of();
        }
    }
}
