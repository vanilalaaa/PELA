package com.pela.notification.adapter.out.persistence;

import com.pela.notification.application.port.out.NotificationReadPort;
import java.util.Collection;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcNotificationReadAdapter implements NotificationReadPort {

    private final JdbcTemplate jdbc;

    public JdbcNotificationReadAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public int unreadCount(UUID userId, Collection<UUID> hiddenActors) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM notification WHERE user_id = ? AND read_at IS NULL"
                + HiddenActors.CONDITION, Integer.class, userId, HiddenActors.parameter(hiddenActors));
        return n == null ? 0 : n;
    }
}
