package com.pela.identity.adapter.out.persistence;

import com.pela.identity.application.port.in.GetPublicProfilesUseCase.PublicProfile;
import com.pela.identity.application.port.out.PublicProfilePort;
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

    @Override
    public List<PublicProfile> findPublicProfiles(Collection<UUID> userIds) {
        return named.query("""
                SELECT user_id, full_name, username, avatar_url, cefr_level FROM users WHERE user_id IN (:ids)
                """, new MapSqlParameterSource("ids", userIds), (rs, i) -> new PublicProfile(
                rs.getObject("user_id", UUID.class), rs.getString("full_name"), rs.getString("username"),
                rs.getString("avatar_url"), rs.getString("cefr_level")));
    }
}
