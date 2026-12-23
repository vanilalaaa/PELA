package com.pela.notification.adapter.out.persistence;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.notification.application.port.out.NotificationStorePort;
import com.pela.notification.domain.NotificationPayload;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcNotificationStoreAdapter implements NotificationStorePort {

    private static final TypeReference<Map<String, Object>> MAP = new TypeReference<>() {
    };

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate named;
    private final ObjectMapper json;

    public JdbcNotificationStoreAdapter(JdbcTemplate jdbc, NamedParameterJdbcTemplate named, ObjectMapper json) {
        this.jdbc = jdbc;
        this.named = named;
        this.json = json;
    }

    @Override
    public boolean insert(UUID notificationId, UUID userId, String type, Map<String, Object> payload,
            String dedupeKey, Instant createdAt) {
        return jdbc.update("""
                INSERT INTO notification (notification_id, user_id, type, payload, dedupe_key, created_at)
                VALUES (?, ?, ?, ?::jsonb, ?, ?)
                ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
                """, notificationId, userId, type, write(payload), dedupeKey, Timestamp.from(createdAt)) == 1;
    }

    @Override
    public Set<UUID> actorIds(UUID userId) {
        return jdbc.queryForList("SELECT DISTINCT payload ->> ? FROM notification WHERE user_id = ? "
                        + "AND payload ->> ? IS NOT NULL", String.class, NotificationPayload.ACTOR_ID, userId,
                NotificationPayload.ACTOR_ID).stream().map(UUID::fromString).collect(Collectors.toSet());
    }

    @Override
    public List<Stored> page(UUID userId, Collection<UUID> hiddenActors, int offset, int limit) {
        return jdbc.query("""
                SELECT notification_id, type, payload::text AS payload, read_at, created_at FROM notification
                WHERE user_id = ?""" + HiddenActors.CONDITION
                + " ORDER BY created_at DESC, notification_id DESC OFFSET ? LIMIT ?", (rs, i) -> {
            Timestamp read = rs.getTimestamp("read_at");
            return new Stored(rs.getObject("notification_id", UUID.class), rs.getString("type"),
                    read(rs.getString("payload")), read == null ? null : read.toInstant(),
                    rs.getTimestamp("created_at").toInstant());
        }, userId, HiddenActors.parameter(hiddenActors), offset, limit);
    }

    @Override
    public int count(UUID userId, Collection<UUID> hiddenActors) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM notification WHERE user_id = ?"
                + HiddenActors.CONDITION, Integer.class, userId, HiddenActors.parameter(hiddenActors));
        return n == null ? 0 : n;
    }

    @Override
    public void markRead(UUID userId, Collection<UUID> notificationIds, Instant at) {
        named.update("""
                UPDATE notification SET read_at = :at
                WHERE user_id = :user AND notification_id IN (:ids) AND read_at IS NULL
                """, new MapSqlParameterSource("at", Timestamp.from(at)).addValue("user", userId)
                .addValue("ids", notificationIds));
    }

    @Override
    public void markAllRead(UUID userId, Instant at) {
        jdbc.update("UPDATE notification SET read_at = ? WHERE user_id = ? AND read_at IS NULL", Timestamp.from(at),
                userId);
    }

    @Override
    public int deleteCreatedBefore(Instant cutoff) {
        return jdbc.update("DELETE FROM notification WHERE created_at < ?", Timestamp.from(cutoff));
    }

    private String write(Map<String, Object> payload) {
        try {
            return json.writeValueAsString(payload == null ? Map.of() : payload);
        } catch (JsonProcessingException ex) {
            throw new IllegalArgumentException("Notification payload is not serialisable", ex);
        }
    }

    private Map<String, Object> read(String raw) {
        try {
            return json.readValue(raw, MAP);
        } catch (JsonProcessingException ex) {
            return Map.of();
        }
    }
}
