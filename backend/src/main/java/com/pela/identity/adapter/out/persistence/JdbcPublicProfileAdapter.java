package com.pela.identity.adapter.out.persistence;

import com.pela.identity.application.port.in.GetPublicProfilesUseCase.PublicProfile;
import com.pela.identity.application.port.out.PublicProfilePort;
import com.pela.shared.domain.text.SearchText;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcPublicProfileAdapter implements PublicProfilePort {

    private final NamedParameterJdbcTemplate named;

    public JdbcPublicProfileAdapter(NamedParameterJdbcTemplate named) {
        this.named = named;
    }

    private static final String COLUMNS = "user_id, full_name, username, avatar_url, cefr_level";

    @Override
    public List<PublicProfile> findPublicProfiles(Collection<UUID> userIds) {
        return named.query("SELECT " + COLUMNS + " FROM users WHERE user_id IN (:ids)",
                new MapSqlParameterSource("ids", userIds), JdbcPublicProfileAdapter::map);
    }

    @Override
    public List<PublicProfile> findActiveLearners(Collection<UUID> userIds) {
        if (userIds.isEmpty()) {
            return List.of();
        }
        return named.query("SELECT " + COLUMNS + """
                 FROM users WHERE user_id IN (:ids) AND status = 'active' AND role = 'learner'
                """, new MapSqlParameterSource("ids", userIds), JdbcPublicProfileAdapter::map);
    }

    @Override
    public boolean learnerExists(UUID userId) {
        return Boolean.TRUE.equals(named.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM users WHERE user_id = :id AND role = 'learner')",
                new MapSqlParameterSource("id", userId), Boolean.class));
    }

    @Override
    public List<PublicProfile> searchActiveLearners(String normalizedQuery, Collection<UUID> excludeIds, int limit) {
        // translate() cùng bảng ký tự với SearchText.normalize để bỏ dấu ở cả hai phía; position() tránh ký tự đại diện LIKE
        var params = new MapSqlParameterSource()
                .addValue("q", normalizedQuery)
                .addValue("from", SearchText.FROM)
                .addValue("to", SearchText.TO)
                .addValue("limit", limit)
                .addValue("noExclude", excludeIds.isEmpty())
                .addValue("exclude", excludeIds.isEmpty() ? List.of(new UUID(0, 0)) : excludeIds);
        return named.query("SELECT " + COLUMNS + """
                 FROM users
                WHERE status = 'active' AND role = 'learner'
                  AND (:noExclude OR user_id NOT IN (:exclude))
                  AND (position(:q IN lower(translate(full_name, :from, :to))) > 0
                       OR position(:q IN coalesce(username, '')) > 0)
                ORDER BY (username = :q) DESC, (position(:q IN coalesce(username, '')) = 1) DESC, full_name, user_id
                LIMIT :limit
                """, params, JdbcPublicProfileAdapter::map);
    }

    @Override
    public List<com.pela.identity.application.port.in.UserDirectoryUseCase.LearnerZone> activeLearnerZones(
            UUID afterUserId, int limit) {
        var params = new MapSqlParameterSource().addValue("after", afterUserId == null ? new UUID(0, 0) : afterUserId)
                .addValue("limit", limit);
        return named.query("""
                SELECT user_id, timezone FROM users
                WHERE status = 'active' AND role = 'learner' AND user_id > :after
                ORDER BY user_id LIMIT :limit
                """, params, (rs, i) -> new com.pela.identity.application.port.in.UserDirectoryUseCase.LearnerZone(
                rs.getObject("user_id", UUID.class), rs.getString("timezone")));
    }

    @Override
    public List<UUID> activeLearnersAtLevel(String cefrLevel, UUID afterUserId, int limit) {
        return named.queryForList("""
                SELECT user_id FROM users
                WHERE status = 'active' AND role = 'learner' AND cefr_level = :level AND user_id > :after
                ORDER BY user_id LIMIT :limit
                """, new MapSqlParameterSource("level", cefrLevel)
                .addValue("after", afterUserId == null ? new UUID(0, 0) : afterUserId).addValue("limit", limit),
                UUID.class);
    }

    private static PublicProfile map(ResultSet rs, int i) throws SQLException {
        return new PublicProfile(rs.getObject("user_id", UUID.class), rs.getString("full_name"),
                rs.getString("username"), rs.getString("avatar_url"), rs.getString("cefr_level"));
    }
}
