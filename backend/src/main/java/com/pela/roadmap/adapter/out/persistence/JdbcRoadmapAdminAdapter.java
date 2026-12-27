package com.pela.roadmap.adapter.out.persistence;

import com.pela.roadmap.application.port.in.RoadmapDrafts.LessonDraft;
import com.pela.roadmap.application.port.in.RoadmapDrafts.TopicDraft;
import com.pela.roadmap.application.port.in.RoadmapDrafts.WordDraft;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.LessonView;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.TopicRow;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.WordEdit;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.WordView;
import com.pela.roadmap.application.port.out.RoadmapAdminPort;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcRoadmapAdminAdapter implements RoadmapAdminPort {

    private static final String ROW = """
            SELECT t.topic_id, t.cefr_level, t.name, t.order_index, t.status,
                   (SELECT count(*) FROM lesson l WHERE l.topic_id = t.topic_id)::int,
                   (SELECT count(*) FROM lesson l JOIN lesson_vocab lv ON lv.lesson_id = l.lesson_id
                     WHERE l.topic_id = t.topic_id)::int,
                   t.created_at, t.updated_at
            FROM topic t
            """;
    private static final String FILTER = """
             WHERE (CAST(:level AS text) IS NULL OR t.cefr_level = :level)
               AND (CAST(:status AS text) IS NULL OR t.status = :status)
               AND (CAST(:q AS text) IS NULL OR position(lower(:q) IN lower(t.name)) > 0)
            """;

    private final NamedParameterJdbcTemplate jdbc;

    public JdbcRoadmapAdminAdapter(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Set<String> existingTopicKeys(Collection<String> levels) {
        return new HashSet<>(jdbc.queryForList(
                "SELECT cefr_level || '|' || lower(name) FROM topic WHERE cefr_level IN (:levels)",
                new MapSqlParameterSource("levels", levels), String.class));
    }

    @Override
    public Set<String> usedTopicOrders(Collection<String> levels) {
        return new HashSet<>(jdbc.queryForList(
                "SELECT cefr_level || '|' || order_index FROM topic WHERE cefr_level IN (:levels)",
                new MapSqlParameterSource("levels", levels), String.class));
    }

    @Override
    public java.util.Map<String, ExistingWord> existingWords(Collection<String> keys) {
        java.util.Map<String, ExistingWord> out = new java.util.HashMap<>();
        if (keys.isEmpty()) {
            return out;
        }
        jdbc.query("""
                SELECT lower(trim(word)) || '|' || lower(trim(coalesce(part_of_speech, ''))) AS k, cefr_level, meaning
                FROM vocabulary
                WHERE owner_user_id IS NULL
                  AND lower(trim(word)) || '|' || lower(trim(coalesce(part_of_speech, ''))) IN (:keys)
                """, new MapSqlParameterSource("keys", keys),
                rs -> {
                    out.putIfAbsent(rs.getString(1), new ExistingWord(rs.getString(2), rs.getString(3)));
                });
        return out;
    }

    /** K23: dùng lại từ curated theo (lower(trim(word)), part_of_speech) — đúng uq_vocab_curated; null nếu chưa có. */
    private UUID curatedVocabId(String word, String pos) {
        return jdbc.query("""
                SELECT vocab_id FROM vocabulary
                WHERE owner_user_id IS NULL AND lower(trim(word)) = lower(trim(:word))
                  AND lower(trim(coalesce(part_of_speech, ''))) = lower(trim(coalesce(CAST(:pos AS text), '')))
                ORDER BY vocab_id LIMIT 1
                """, new MapSqlParameterSource("word", word).addValue("pos", pos),
                (rs, i) -> rs.getObject(1, UUID.class)).stream().findFirst().orElse(null);
    }

    @Override
    public boolean usedByOtherTopics(UUID vocabId, UUID topicId) {
        Boolean b = jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM lesson_vocab lv JOIN lesson l ON l.lesson_id = lv.lesson_id
                               WHERE lv.vocab_id = :v AND l.topic_id <> :t)
                """, new MapSqlParameterSource("v", vocabId).addValue("t", topicId), Boolean.class);
        return Boolean.TRUE.equals(b);
    }

    @Override
    public java.util.Map<UUID, String> names(java.util.Collection<UUID> topicIds) {
        java.util.Map<UUID, String> found = new java.util.HashMap<>();
        jdbc.query("SELECT topic_id, name FROM topic WHERE topic_id IN (:ids)", new MapSqlParameterSource("ids", topicIds),
                (org.springframework.jdbc.core.RowCallbackHandler) rs -> found.put(rs.getObject(1, UUID.class),
                        rs.getString(2)));
        return found;
    }

    @Override
    public boolean deleteDraft(UUID topicId) {
        var p = new MapSqlParameterSource("t", topicId);
        if (jdbc.query("SELECT 1 FROM topic WHERE topic_id = :t AND status = 'draft' FOR UPDATE", p,
                (rs, i) -> 1).isEmpty()) {
            return false;
        }
        List<UUID> vocab = jdbc.queryForList("""
                SELECT DISTINCT lv.vocab_id FROM lesson_vocab lv JOIN lesson l ON l.lesson_id = lv.lesson_id
                WHERE l.topic_id = :t
                """, p, UUID.class);
        jdbc.update("DELETE FROM topic WHERE topic_id = :t", p);
        if (!vocab.isEmpty()) {
            // Từ do Topic nháp tạo ra mà không còn nơi nào dùng (Topic khác, thẻ ôn, Challenge, Writing, nhật ký)
            jdbc.update("""
                    DELETE FROM vocabulary v WHERE v.vocab_id IN (:ids) AND v.owner_user_id IS NULL
                      AND NOT EXISTS (SELECT 1 FROM lesson_vocab x WHERE x.vocab_id = v.vocab_id)
                      AND NOT EXISTS (SELECT 1 FROM review_card x WHERE x.vocab_id = v.vocab_id)
                      AND NOT EXISTS (SELECT 1 FROM challenge_item x WHERE x.vocab_id = v.vocab_id)
                      AND NOT EXISTS (SELECT 1 FROM writing_vocab_suggestion x WHERE x.vocab_id = v.vocab_id)
                      AND NOT EXISTS (SELECT 1 FROM answer_log x WHERE x.vocab_id = v.vocab_id)
                    """, new MapSqlParameterSource("ids", vocab));
        }
        return true;
    }

    @Override
    public UUID insertTopic(TopicDraft topic) {
        var p = new MapSqlParameterSource("level", topic.cefrLevel()).addValue("name", topic.name())
                .addValue("order", topic.orderIndex());
        jdbc.query("SELECT pg_advisory_xact_lock(hashtext('topic_order:' || :level))", p, rs -> {
        });
        UUID topicId = jdbc.queryForObject("""
                INSERT INTO topic (cefr_level, name, order_index, status)
                VALUES (:level, :name, COALESCE(CAST(:order AS int),
                        (SELECT COALESCE(max(order_index), 0) + 1 FROM topic WHERE cefr_level = :level)), 'draft')
                RETURNING topic_id
                """, p, UUID.class);
        for (LessonDraft lesson : topic.lessons()) {
            UUID lessonId = jdbc.queryForObject("""
                    INSERT INTO lesson (topic_id, order_index, new_word_count, status)
                    VALUES (:topic, :order, :count, 'draft') RETURNING lesson_id
                    """, new MapSqlParameterSource("topic", topicId).addValue("order", lesson.orderIndex())
                    .addValue("count", lesson.words().size()), UUID.class);
            for (WordDraft w : lesson.words()) {
                UUID reused = curatedVocabId(w.word().strip(), blank(w.partOfSpeech()));
                UUID vocabId = reused != null ? reused : jdbc.queryForObject("""
                        INSERT INTO vocabulary (word, meaning, part_of_speech, ipa, example_sentence, example_meaning,
                                                audio_url, image_url, topic, cefr_level, source)
                        VALUES (:word, :meaning, :pos, :ipa, :ex, :exm, :audio, :image, :topic, :level, 'curated')
                        RETURNING vocab_id
                        """, new MapSqlParameterSource("word", w.word().strip()).addValue("meaning", w.meaning().strip())
                        .addValue("pos", blank(w.partOfSpeech())).addValue("ipa", blank(w.ipa()))
                        .addValue("ex", blank(w.exampleSentence())).addValue("exm", blank(w.exampleMeaning()))
                        .addValue("audio", blank(w.audioUrl())).addValue("image", blank(w.imageUrl()))
                        .addValue("topic", topic.name()).addValue("level", topic.cefrLevel()), UUID.class);
                jdbc.update("INSERT INTO lesson_vocab (lesson_id, vocab_id, is_new_word) VALUES (:l, :v, true)",
                        new MapSqlParameterSource("l", lessonId).addValue("v", vocabId));
            }
        }
        return topicId;
    }

    @Override
    public List<TopicRow> page(String cefrLevel, String status, String q, int offset, int limit) {
        return jdbc.query(ROW + FILTER + " ORDER BY t.cefr_level, t.order_index LIMIT :limit OFFSET :offset",
                filter(cefrLevel, status, q).addValue("limit", limit).addValue("offset", offset), this::row);
    }

    @Override
    public long count(String cefrLevel, String status, String q) {
        Long n = jdbc.queryForObject("SELECT count(*) FROM topic t" + FILTER, filter(cefrLevel, status, q), Long.class);
        return n == null ? 0 : n;
    }

    @Override
    public Optional<TopicRow> find(UUID topicId) {
        return jdbc.query(ROW + " WHERE t.topic_id = :id", new MapSqlParameterSource("id", topicId), this::row)
                .stream().findFirst();
    }

    @Override
    public List<LessonView> lessons(UUID topicId) {
        Map<UUID, LessonView> lessons = new LinkedHashMap<>();
        jdbc.query("""
                SELECT l.lesson_id, l.order_index, l.status, v.vocab_id, v.word, v.part_of_speech, v.ipa, v.meaning,
                       v.example_sentence, v.example_meaning, v.image_url, v.audio_url
                FROM lesson l
                LEFT JOIN lesson_vocab lv ON lv.lesson_id = l.lesson_id
                LEFT JOIN vocabulary v ON v.vocab_id = lv.vocab_id
                WHERE l.topic_id = :id
                ORDER BY l.order_index, v.word
                """, new MapSqlParameterSource("id", topicId), rs -> {
            UUID lessonId = rs.getObject(1, UUID.class);
            LessonView lesson = lessons.computeIfAbsent(lessonId,
                    id -> {
                        try {
                            return new LessonView(id, rs.getInt(2), rs.getString(3), new ArrayList<>());
                        } catch (SQLException e) {
                            throw new IllegalStateException(e);
                        }
                    });
            UUID vocabId = rs.getObject(4, UUID.class);
            if (vocabId != null) {
                lesson.words().add(new WordView(vocabId, rs.getString(5), rs.getString(6), rs.getString(7),
                        rs.getString(8), rs.getString(9), rs.getString(10), rs.getString(11), rs.getString(12)));
            }
        });
        return lessons.values().stream().map(l -> new LessonView(l.lessonId(), l.orderIndex(), l.status(),
                List.copyOf(l.words()))).toList();
    }

    @Override
    public void rename(UUID topicId, String name, Instant at) {
        jdbc.update("UPDATE topic SET name = :name, updated_at = :at WHERE topic_id = :id",
                new MapSqlParameterSource("id", topicId).addValue("name", name).addValue("at", Timestamp.from(at)));
        jdbc.update("""
                UPDATE vocabulary SET topic = :name
                WHERE vocab_id IN (SELECT lv.vocab_id FROM lesson l JOIN lesson_vocab lv ON lv.lesson_id = l.lesson_id
                                   WHERE l.topic_id = :id)
                """, new MapSqlParameterSource("id", topicId).addValue("name", name));
    }

    @Override
    public void updateWord(WordEdit w) {
        jdbc.update("""
                UPDATE vocabulary SET
                    word = COALESCE(CAST(:word AS text), word),
                    meaning = COALESCE(CAST(:meaning AS text), meaning),
                    part_of_speech = CASE WHEN CAST(:pos AS text) IS NULL THEN part_of_speech ELSE NULLIF(:pos, '') END,
                    ipa = CASE WHEN CAST(:ipa AS text) IS NULL THEN ipa ELSE NULLIF(:ipa, '') END,
                    example_sentence = CASE WHEN CAST(:ex AS text) IS NULL THEN example_sentence ELSE NULLIF(:ex, '') END,
                    example_meaning = CASE WHEN CAST(:exm AS text) IS NULL THEN example_meaning ELSE NULLIF(:exm, '') END,
                    image_url = CASE WHEN CAST(:image AS text) IS NULL THEN image_url ELSE NULLIF(:image, '') END,
                    audio_url = CASE WHEN CAST(:audio AS text) IS NULL THEN audio_url ELSE NULLIF(:audio, '') END
                WHERE vocab_id = :id
                """, new MapSqlParameterSource("id", w.vocabId()).addValue("word", strip(w.word()))
                .addValue("meaning", strip(w.meaning())).addValue("pos", strip(w.partOfSpeech()))
                .addValue("ipa", strip(w.ipa())).addValue("ex", strip(w.exampleSentence()))
                .addValue("exm", strip(w.exampleMeaning())).addValue("image", strip(w.imageUrl()))
                .addValue("audio", strip(w.audioUrl())));
    }

    @Override
    public void touch(UUID topicId, Instant at) {
        jdbc.update("UPDATE topic SET updated_at = :at WHERE topic_id = :id",
                new MapSqlParameterSource("id", topicId).addValue("at", Timestamp.from(at)));
    }

    @Override
    public boolean publish(UUID topicId, Instant at) {
        var p = new MapSqlParameterSource("id", topicId).addValue("at", Timestamp.from(at));
        if (jdbc.update("UPDATE topic SET status = 'published', updated_at = :at WHERE topic_id = :id AND status = 'draft'",
                p) == 0) {
            return false;
        }
        jdbc.update("UPDATE lesson SET status = 'published' WHERE topic_id = :id", p);
        return true;
    }

    private static MapSqlParameterSource filter(String level, String status, String q) {
        return new MapSqlParameterSource("level", level).addValue("status", status).addValue("q", q);
    }

    private TopicRow row(ResultSet rs, int i) throws SQLException {
        return new TopicRow(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getInt(4),
                rs.getString(5), rs.getInt(6), rs.getInt(7), rs.getTimestamp(8).toInstant(),
                rs.getTimestamp(9).toInstant());
    }

    private static String blank(String s) {
        return s == null || s.isBlank() ? null : s.strip();
    }

    private static String strip(String s) {
        return s == null ? null : s.strip();
    }
}
