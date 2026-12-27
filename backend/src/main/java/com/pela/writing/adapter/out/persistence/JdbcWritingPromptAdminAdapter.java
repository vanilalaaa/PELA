package com.pela.writing.adapter.out.persistence;

import com.pela.writing.application.port.in.WritingPromptAdminUseCase.PromptEdit;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase.PromptRow;
import com.pela.writing.application.port.out.WritingPromptAdminPort;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcWritingPromptAdminAdapter implements WritingPromptAdminPort {

    private static final String COLUMNS = """
            SELECT question_id, question_text, question_type, topic, cefr_level,
                   (payload ->> 'min_words')::int, (payload ->> 'max_words')::int, payload ->> 'rubric_hint',
                   status, embedding_vector IS NOT NULL, embedding_model, created_at, retired_at
            FROM question_bank
            """;
    private static final String FILTER = """
             WHERE question_purpose = 'writing_prompt'
               AND (CAST(:status AS text) IS NULL OR status = :status)
               AND (CAST(:topic AS text) IS NULL OR topic = :topic)
               AND (CAST(:level AS text) IS NULL OR cefr_level = :level)
               AND (CAST(:type AS text) IS NULL OR question_type = :type)
               AND (CAST(:q AS text) IS NULL OR position(lower(:q) IN lower(question_text)) > 0)
            """;

    private final NamedParameterJdbcTemplate jdbc;

    public JdbcWritingPromptAdminAdapter(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private static MapSqlParameterSource params(Filter f) {
        return new MapSqlParameterSource().addValue("status", f.status()).addValue("topic", f.topic())
                .addValue("level", f.cefrLevel()).addValue("type", f.taskType()).addValue("q", f.q());
    }

    /** Tên trường của client không bao giờ ghép vào SQL. */
    private static String orderBy(String field, boolean ascending) {
        String column = switch (field) {
            case "title" -> "lower(question_text)";
            case "taskType" -> "question_type";
            case "topic" -> "lower(topic)";
            case "cefrLevel" -> "cefr_level";
            case "minWords" -> "(payload ->> 'min_words')::int";
            case "createdAt" -> "created_at";
            default -> throw new IllegalArgumentException("Unknown sort field");
        };
        return " ORDER BY " + column + (ascending ? " ASC" : " DESC") + " NULLS LAST, question_id";
    }

    @Override
    public List<PromptRow> page(Filter filter, String sortField, boolean ascending, int offset, int limit) {
        return jdbc.query(COLUMNS + FILTER + orderBy(sortField, ascending) + " LIMIT :limit OFFSET :offset",
                params(filter).addValue("limit", limit).addValue("offset", offset), this::row);
    }

    @Override
    public long count(Filter filter) {
        Long n = jdbc.queryForObject("SELECT count(*) FROM question_bank" + FILTER,
                params(filter), Long.class);
        return n == null ? 0 : n;
    }

    @Override
    public Optional<PromptRow> find(UUID questionId) {
        return jdbc.query(COLUMNS + " WHERE question_purpose = 'writing_prompt' AND question_id = :id",
                new MapSqlParameterSource("id", questionId), this::row).stream().findFirst();
    }

    @Override
    public Optional<PromptRow> findForUpdate(UUID questionId) {
        return jdbc.query(COLUMNS + " WHERE question_purpose = 'writing_prompt' AND question_id = :id FOR UPDATE",
                new MapSqlParameterSource("id", questionId), this::row).stream().findFirst();
    }

    @Override
    public void insert(com.pela.writing.application.port.in.WritingPromptAdminUseCase.NewPrompt p, float[] embedding,
            String embeddingModel) {
        jdbc.update("""
                INSERT INTO question_bank (question_id, question_text, question_type, question_purpose, payload,
                    embedding_vector, embedding_model, topic, cefr_level, status, created_by)
                VALUES (:id, :text, :type, 'writing_prompt',
                    jsonb_build_object('min_words', CAST(:min AS int), 'max_words', CAST(:max AS int),
                        'rubric_hint', CAST(:hint AS text)),
                    CAST(:vector AS vector), :model, :topic, :level, 'active', :by)
                """, new MapSqlParameterSource("id", p.questionId()).addValue("text", p.text())
                .addValue("type", p.taskType()).addValue("min", p.minWords()).addValue("max", p.maxWords())
                .addValue("hint", p.rubricHint()).addValue("vector", literal(embedding))
                .addValue("model", embeddingModel).addValue("topic", p.topic()).addValue("level", p.cefrLevel())
                .addValue("by", p.createdBy()));
    }

    /** Dạng văn bản của pgvector: [x1,x2,...]. */
    static String literal(float[] vector) {
        StringBuilder sb = new StringBuilder(vector.length * 12).append('[');
        for (int i = 0; i < vector.length; i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append(Float.toString(vector[i]));
        }
        return sb.append(']').toString();
    }

    @Override
    public void update(UUID questionId, PromptEdit e) {
        jdbc.update("""
                UPDATE question_bank SET
                    question_text = COALESCE(CAST(:text AS text), question_text),
                    payload = payload
                        || CASE WHEN CAST(:min AS int) IS NULL THEN '{}'::jsonb
                                ELSE jsonb_build_object('min_words', CAST(:min AS int)) END
                        || CASE WHEN CAST(:max AS int) IS NULL THEN '{}'::jsonb
                                ELSE jsonb_build_object('max_words', CAST(:max AS int)) END
                        || CASE WHEN CAST(:hint AS text) IS NULL THEN '{}'::jsonb
                                ELSE jsonb_build_object('rubric_hint', CAST(:hint AS text)) END
                WHERE question_id = :id AND question_purpose = 'writing_prompt'
                """, new MapSqlParameterSource("id", questionId).addValue("text", e.text())
                .addValue("min", e.minWords()).addValue("max", e.maxWords()).addValue("hint", e.rubricHint()));
    }

    @Override
    public boolean retire(UUID questionId, Instant at) {
        return jdbc.update("""
                UPDATE question_bank SET status = 'retired', retired_at = :at
                WHERE question_id = :id AND question_purpose = 'writing_prompt' AND status = 'active'
                """, new MapSqlParameterSource("id", questionId).addValue("at", Timestamp.from(at))) > 0;
    }

    private PromptRow row(ResultSet rs, int i) throws SQLException {
        return new PromptRow(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getString(4),
                rs.getString(5), (Integer) rs.getObject(6), (Integer) rs.getObject(7), rs.getString(8),
                rs.getString(9), rs.getBoolean(10), rs.getString(11), instant(rs.getTimestamp(12)),
                instant(rs.getTimestamp(13)));
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }

    @Override
    public java.util.Map<UUID, String> texts(java.util.Collection<UUID> questionIds) {
        java.util.Map<UUID, String> found = new java.util.HashMap<>();
        jdbc.query("SELECT question_id, question_text FROM question_bank WHERE question_id IN (:ids)", new MapSqlParameterSource("ids", questionIds),
                (org.springframework.jdbc.core.RowCallbackHandler) rs -> found.put(rs.getObject(1, UUID.class),
                        rs.getString(2)));
        return found;
    }

    @Override
    public List<String> topics() {
        return jdbc.getJdbcTemplate().queryForList("""
                SELECT DISTINCT topic FROM question_bank
                WHERE question_purpose = 'writing_prompt' AND topic IS NOT NULL
                ORDER BY topic
                """, String.class);
    }
}
