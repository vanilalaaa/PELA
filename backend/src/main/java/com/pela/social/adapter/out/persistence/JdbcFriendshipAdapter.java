package com.pela.social.adapter.out.persistence;

import com.pela.social.application.port.out.FriendshipPort;
import com.pela.social.domain.Friendship;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcFriendshipAdapter implements FriendshipPort {

    private static final String COLUMNS = "friendship_id, user_id, friend_id, status, created_at";

    private final JdbcTemplate jdbc;

    public JdbcFriendshipAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<Friendship> activeBetween(UUID a, UUID b) {
        return jdbc.query("SELECT " + COLUMNS + """
                 FROM friendship WHERE status IN ('pending', 'accepted')
                  AND ((user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?))
                """, JdbcFriendshipAdapter::map, a, b, b, a).stream().findFirst();
    }

    @Override
    public Optional<Friendship> findById(UUID friendshipId) {
        return jdbc.query("SELECT " + COLUMNS + " FROM friendship WHERE friendship_id = ?",
                JdbcFriendshipAdapter::map, friendshipId).stream().findFirst();
    }

    @Override
    public List<Friendship> activeInvolving(UUID userId) {
        return jdbc.query("SELECT " + COLUMNS + """
                 FROM friendship WHERE status IN ('pending', 'accepted') AND (user_id = ? OR friend_id = ?)
                """, JdbcFriendshipAdapter::map, userId, userId);
    }

    @Override
    public boolean insertPending(UUID friendshipId, UUID requesterId, UUID addresseeId, Instant createdAt) {
        try {
            jdbc.update("""
                    INSERT INTO friendship (friendship_id, user_id, friend_id, status, created_at)
                    VALUES (?, ?, ?, 'pending', ?)
                    """, friendshipId, requesterId, addresseeId, Timestamp.from(createdAt));
            return true;
        } catch (DuplicateKeyException ex) {
            return false;
        }
    }

    @Override
    public boolean resolvePending(UUID friendshipId, String newStatus) {
        return jdbc.update("UPDATE friendship SET status = ? WHERE friendship_id = ? AND status = 'pending'",
                newStatus, friendshipId) == 1;
    }

    @Override
    public boolean deletePending(UUID friendshipId) {
        return jdbc.update("DELETE FROM friendship WHERE friendship_id = ? AND status = 'pending'",
                friendshipId) == 1;
    }

    @Override
    public boolean deleteAccepted(UUID a, UUID b) {
        return jdbc.update("""
                DELETE FROM friendship WHERE status = 'accepted'
                  AND ((user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?))
                """, a, b, b, a) > 0;
    }

    @Override
    public int countAccepted(UUID userId) {
        Integer n = jdbc.queryForObject(
                "SELECT count(*) FROM friendship WHERE status = 'accepted' AND (user_id = ? OR friend_id = ?)",
                Integer.class, userId, userId);
        return n == null ? 0 : n;
    }

    @Override
    public void deleteAllBetween(UUID a, UUID b) {
        jdbc.update("DELETE FROM friendship WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)",
                a, b, b, a);
    }

    private static Friendship map(ResultSet rs, int i) throws SQLException {
        return new Friendship(rs.getObject("friendship_id", UUID.class), rs.getObject("user_id", UUID.class),
                rs.getObject("friend_id", UUID.class), rs.getString("status"),
                rs.getTimestamp("created_at").toInstant());
    }
}
