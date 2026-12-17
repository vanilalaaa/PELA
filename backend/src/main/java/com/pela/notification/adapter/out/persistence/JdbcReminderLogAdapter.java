package com.pela.notification.adapter.out.persistence;

import com.pela.notification.application.port.out.ReminderLogPort;
import java.sql.Date;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcReminderLogAdapter implements ReminderLogPort {

    private final JdbcTemplate jdbc;

    public JdbcReminderLogAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public boolean claim(UUID userId, String type, LocalDate localDate) {
        return jdbc.update("""
                INSERT INTO reminder_sent (user_id, type, last_local_date) VALUES (?, ?, ?)
                ON CONFLICT (user_id, type) DO UPDATE SET last_local_date = EXCLUDED.last_local_date
                WHERE reminder_sent.last_local_date < EXCLUDED.last_local_date
                """, userId, type, Date.valueOf(localDate)) == 1;
    }
}
