package com.pela.onboarding.adapter.out.persistence;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.onboarding.application.port.out.SurveyPort;
import com.pela.onboarding.domain.SurveyAnswers;
import com.pela.onboarding.domain.SurveyField;
import com.pela.onboarding.domain.SurveyLevelRule;
import com.pela.onboarding.domain.SurveyQuestion;
import com.pela.shared.domain.CefrLevel;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcSurveyAdapter implements SurveyPort {

    private static final ObjectMapper JSON = new ObjectMapper();

    private final JdbcTemplate jdbc;

    public JdbcSurveyAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<SurveyQuestion> activeQuestions() {
        return jdbc.query("""
                SELECT question_id, position, field_key, text, options::text, max_choices, required
                FROM survey_question WHERE is_active AND field_key IS NOT NULL ORDER BY position
                """, (rs, i) -> new SurveyQuestion(rs.getObject(1, UUID.class), rs.getInt(2),
                SurveyField.fromKey(rs.getString(3)).orElseThrow(), rs.getString(4), options(rs.getString(5)),
                rs.getInt(6), rs.getBoolean(7)));
    }

    @Override
    public List<SurveyLevelRule> activeRules() {
        return jdbc.query("SELECT answer_pattern::text, cefr_level, priority FROM survey_level_rule WHERE is_active",
                (rs, i) -> new SurveyLevelRule(read(rs.getString(1), new TypeReference<Map<String, String>>() { }),
                        rs.getString(2), rs.getInt(3)));
    }

    @Override
    public List<RuleRow> activeRuleRows() {
        return jdbc.query("""
                SELECT rule_id, answer_pattern::text, cefr_level, priority FROM survey_level_rule
                WHERE is_active ORDER BY priority
                """, (rs, i) -> new RuleRow(rs.getObject(1, UUID.class),
                read(rs.getString(2), new TypeReference<Map<String, String>>() { }), rs.getString(3), rs.getInt(4)));
    }

    @Override
    public void replaceRules(List<NewRule> rules) {
        jdbc.execute("LOCK TABLE survey_level_rule IN SHARE ROW EXCLUSIVE MODE");
        // priority UNIQUE gồm cả luật đã tắt: dời luật cũ lên trên max hiện có
        jdbc.update("""
                UPDATE survey_level_rule
                SET is_active = false, priority = priority + (SELECT max(priority) FROM survey_level_rule) + 1000
                WHERE is_active
                """);
        for (NewRule r : rules) {
            jdbc.update("""
                    INSERT INTO survey_level_rule (rule_id, answer_pattern, cefr_level, priority, is_active)
                    VALUES (?, ?::jsonb, ?, ?, true)
                    """, r.ruleId(), write(r.pattern()), r.cefrLevel(), r.priority());
        }
    }

    @Override
    public Optional<CefrLevel> orientedLevel(UUID userId) {
        return jdbc.query("SELECT oriented_level FROM survey_response WHERE user_id = ?",
                (rs, i) -> CefrLevel.of(rs.getString(1)), userId).stream().findFirst();
    }

    @Override
    public CefrLevel saveFirstResponse(UUID userId, SurveyAnswers answers, CefrLevel orientedLevel, Instant at) {
        jdbc.update("""
                INSERT INTO survey_response (user_id, answers, oriented_level, created_at) VALUES (?, ?::jsonb, ?, ?)
                ON CONFLICT (user_id) DO NOTHING
                """, userId, write(answers), orientedLevel.name(), Timestamp.from(at));
        return orientedLevel(userId).orElseThrow();
    }

    private static List<SurveyQuestion.Option> options(String json) {
        List<Map<String, String>> raw = read(json, new TypeReference<>() { });
        return raw.stream().map(o -> new SurveyQuestion.Option(o.get("key"), o.get("text"))).toList();
    }

    private static <T> T read(String json, TypeReference<T> type) {
        try {
            return JSON.readValue(json, type);
        } catch (Exception e) {
            throw new IllegalStateException("Invalid survey JSON", e);
        }
    }

    private static String write(Object value) {
        try {
            return JSON.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
