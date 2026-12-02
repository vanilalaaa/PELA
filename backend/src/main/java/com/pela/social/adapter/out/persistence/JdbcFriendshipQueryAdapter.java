package com.pela.social.adapter.out.persistence;

import com.pela.social.application.port.out.FriendshipQueryPort;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcFriendshipQueryAdapter implements FriendshipQueryPort {

    private final JdbcTemplate jdbc;

    public JdbcFriendshipQueryAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Set<UUID> acceptedFriendIds(UUID userId) {
        return new HashSet<>(jdbc.queryForList("""
                SELECT CASE WHEN user_id = ? THEN friend_id ELSE user_id END FROM friendship
                WHERE status = 'accepted' AND (user_id = ? OR friend_id = ?)
                """, UUID.class, userId, userId, userId));
    }

    @Override
    public Set<UUID> blockedEitherWay(UUID userId) {
        return new HashSet<>(jdbc.queryForList("""
                SELECT blocked_id FROM user_block WHERE blocker_id = ?
                UNION SELECT blocker_id FROM user_block WHERE blocked_id = ?
                """, UUID.class, userId, userId));
    }
}
