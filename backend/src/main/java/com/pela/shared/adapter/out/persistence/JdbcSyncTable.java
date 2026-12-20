package com.pela.shared.adapter.out.persistence;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.shared.application.port.out.SyncTablePort;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

/**
 * {@link SyncTablePort} từ một câu SELECT. Ba cột đầu phải là {@code sync_id} (text), {@code sync_visible} (boolean),
 * {@code sync_changed} (xid8); các cột còn lại đặt tên đúng như trường JSON. Tham số dùng được: {@code :userId},
 * {@code :level}, {@code :since}, {@code :cards}, {@code :changedCards} (hai tham số cuối là chuỗi uuid[]).
 */
public final class JdbcSyncTable implements SyncTablePort {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final int META_COLUMNS = 3;

    private final String table;
    private final String sql;
    private final NamedParameterJdbcTemplate jdbc;

    public JdbcSyncTable(String table, JdbcTemplate jdbc, String select) {
        this.table = table;
        this.jdbc = new NamedParameterJdbcTemplate(jdbc);
        this.sql = "SELECT * FROM (" + select + """
                ) q
                WHERE (:full OR q.sync_changed >= CAST(CAST(:since AS text) AS xid8))
                  AND (NOT :full OR q.sync_visible)
                  AND q.sync_id COLLATE "C" > :after
                ORDER BY q.sync_id COLLATE "C" LIMIT :limit
                """;
    }

    @Override
    public String table() {
        return table;
    }

    @Override
    public List<SyncRow> changes(SyncScope scope, String afterId, int limit) {
        var params = new MapSqlParameterSource()
                .addValue("userId", scope.userId())
                .addValue("level", scope.cefrLevel())
                .addValue("since", scope.sinceXid())
                .addValue("full", scope.full())
                .addValue("cards", uuidArray(scope.cardVocabIds()))
                .addValue("changedCards", uuidArray(scope.changedCardVocabIds()))
                .addValue("after", afterId)
                .addValue("limit", limit);
        return jdbc.query(sql, params, (rs, i) -> new SyncRow(rs.getString("sync_id"),
                rs.getBoolean("sync_visible") ? value(rs) : null));
    }

    private static String uuidArray(List<UUID> ids) {
        return ids.stream().map(UUID::toString).collect(Collectors.joining(",", "{", "}"));
    }

    private static Map<String, Object> value(ResultSet rs) throws SQLException {
        ResultSetMetaData meta = rs.getMetaData();
        Map<String, Object> value = new LinkedHashMap<>();
        value.put("id", rs.getString("sync_id"));
        for (int c = META_COLUMNS + 1; c <= meta.getColumnCount(); c++) {
            value.put(meta.getColumnLabel(c), convert(rs, c, meta.getColumnTypeName(c)));
        }
        return value;
    }

    private static Object convert(ResultSet rs, int column, String type) throws SQLException {
        if (type.equals("jsonb")) {
            String json = rs.getString(column);
            try {
                return json == null ? null : JSON.readTree(json);
            } catch (JsonProcessingException e) {
                throw new IllegalStateException("Invalid JSON column in sync table");
            }
        }
        return switch (rs.getObject(column)) {
            case null -> null;
            case Timestamp t -> t.toInstant();
            case Date d -> d.toLocalDate();
            case Object other -> other;
        };
    }
}
