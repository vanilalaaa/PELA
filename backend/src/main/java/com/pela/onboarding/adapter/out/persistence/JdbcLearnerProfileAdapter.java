package com.pela.onboarding.adapter.out.persistence;

import com.pela.onboarding.application.port.out.LearnerProfilePort;
import java.sql.Array;
import java.sql.SQLException;
import java.util.Arrays;
import com.pela.onboarding.domain.SurveyAnswers;
import java.time.Instant;
import java.util.Optional;
import java.sql.Timestamp;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcLearnerProfileAdapter implements LearnerProfilePort {

    private final JdbcTemplate jdbc;

    public JdbcLearnerProfileAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<String> interests(UUID userId) {
        return jdbc.query("SELECT interests FROM learner_profile WHERE user_id = ?", rs -> {
            if (!rs.next()) {
                return List.<String>of();
            }
            Array array = rs.getArray("interests");
            return array == null ? List.<String>of() : toList(array);
        }, userId);
    }

    @Override
    public Optional<SurveyAnswers> answers(UUID userId) {
        return jdbc.query("""
                SELECT occupation, occupation_other, learning_goals, interests, daily_goal_minutes, self_assessed_level
                FROM learner_profile WHERE user_id = ?
                """, (rs, i) -> new SurveyAnswers(rs.getString(1), rs.getString(2),
                toList(rs.getArray(3)), toList(rs.getArray(4)), (Integer) rs.getObject(5), rs.getString(6)), userId)
                .stream().findFirst();
    }

    @Override
    public void save(UUID userId, SurveyAnswers a, Instant at) {
        jdbc.update(con -> {
            var ps = con.prepareStatement("""
                    INSERT INTO learner_profile (user_id, occupation, occupation_other, learning_goals, interests,
                        daily_goal_minutes, self_assessed_level, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT (user_id) DO UPDATE SET occupation = EXCLUDED.occupation,
                        occupation_other = EXCLUDED.occupation_other, learning_goals = EXCLUDED.learning_goals,
                        interests = EXCLUDED.interests, daily_goal_minutes = EXCLUDED.daily_goal_minutes,
                        self_assessed_level = EXCLUDED.self_assessed_level, updated_at = EXCLUDED.updated_at
                    """);
            ps.setObject(1, userId);
            ps.setString(2, a.occupation());
            ps.setString(3, a.occupationOther());
            ps.setArray(4, con.createArrayOf("text", a.learningGoals().toArray()));
            ps.setArray(5, con.createArrayOf("text", a.interests().toArray()));
            ps.setObject(6, a.dailyGoalMinutes());
            ps.setString(7, a.selfAssessedLevel());
            ps.setTimestamp(8, Timestamp.from(at));
            return ps;
        });
    }

    private static List<String> toList(Array array) throws SQLException {
        if (array == null) {
            return List.of();
        }
        return Arrays.stream((String[]) array.getArray()).toList();
    }
}
