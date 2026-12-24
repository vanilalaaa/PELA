package com.pela.roadmap.adapter.out.persistence;

import com.pela.roadmap.application.port.in.VocabularyCatalogUseCase.CatalogEntry;
import com.pela.roadmap.application.port.in.VocabularyCatalogUseCase.WordDetail;
import com.pela.roadmap.application.port.out.VocabularyPort;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcVocabularyAdapter implements VocabularyPort {

    private final JdbcTemplate jdbc;

    public JdbcVocabularyAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Map<String, CatalogEntry> findCurated(Collection<String> lowercaseWords) {
        List<Object> args = new ArrayList<>(lowercaseWords);
        String placeholders = String.join(",", Collections.nCopies(lowercaseWords.size(), "?"));
        Map<String, CatalogEntry> result = new HashMap<>();
        // Cùng một từ có thể có nhiều từ loại; lấy bản đầu tiên theo vocab_id để kết quả ổn định
        jdbc.query("""
                SELECT DISTINCT ON (lower(word)) lower(word) AS word, vocab_id, cefr_level
                FROM vocabulary
                WHERE owner_user_id IS NULL AND lower(word) IN (%s)
                ORDER BY lower(word), vocab_id
                """.formatted(placeholders),
                rs -> {
                    result.put(rs.getString("word"),
                            new CatalogEntry(rs.getObject("vocab_id", UUID.class), rs.getString("cefr_level")));
                }, args.toArray());
        return result;
    }

    @Override
    public UUID insertPrivateWordIfAbsent(UUID ownerId, String word, String meaningVi, String exampleSentence,
            String cefrLevel) {
        jdbc.update("""
                INSERT INTO vocabulary (word, meaning, example_sentence, cefr_level, source, owner_user_id)
                VALUES (?, ?, ?, ?, 'writing', ?)
                ON CONFLICT DO NOTHING
                """, word, meaningVi, exampleSentence, cefrLevel, ownerId);
        return jdbc.queryForObject("""
                SELECT vocab_id FROM vocabulary
                WHERE owner_user_id = ? AND lower(word) = lower(?) AND part_of_speech IS NULL
                """, UUID.class, ownerId, word);
    }

    @Override
    public List<com.pela.shared.domain.generator.VocabEntry> publishedLevelVocabulary(String cefrLevel) {
        return jdbc.query("""
                -- K23: topic/cấp lấy theo Topic chứa từ (lesson_vocab), không theo vocabulary.topic/cefr_level,
                -- để từ dùng lại từ cấp khác vẫn cùng nhóm nhiễu với từ của cấp này
                SELECT DISTINCT ON (v.vocab_id) v.vocab_id, v.word, v.meaning, v.example_sentence, v.audio_url,
                       t.name, t.cefr_level
                FROM vocabulary v
                JOIN lesson_vocab lv ON lv.vocab_id = v.vocab_id
                JOIN lesson l ON l.lesson_id = lv.lesson_id AND l.status = 'published'
                JOIN topic t ON t.topic_id = l.topic_id AND t.status = 'published'
                WHERE t.cefr_level = ?
                ORDER BY v.vocab_id, t.order_index
                """, (rs, i) -> new com.pela.shared.domain.generator.VocabEntry(rs.getObject(1, UUID.class),
                rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6),
                rs.getString(7)), cefrLevel);
    }

    @Override
    public Map<UUID, List<com.pela.roadmap.domain.LessonWord>> lessonWords(Collection<UUID> lessonIds) {
        Map<UUID, List<com.pela.roadmap.domain.LessonWord>> result = new HashMap<>();
        jdbc.query("""
                SELECT v.vocab_id, v.word, v.meaning, v.part_of_speech, v.ipa, v.example_sentence, v.example_meaning,
                       v.audio_url, v.image_url, v.topic, v.cefr_level, lv.is_new_word, lv.lesson_id
                FROM lesson_vocab lv JOIN vocabulary v ON v.vocab_id = lv.vocab_id
                WHERE lv.lesson_id = ANY (?) ORDER BY v.vocab_id
                """, ps -> ps.setArray(1, ps.getConnection().createArrayOf("uuid", lessonIds.toArray())), rs -> {
            result.computeIfAbsent(rs.getObject(13, UUID.class), k -> new ArrayList<>())
                    .add(new com.pela.roadmap.domain.LessonWord(rs.getObject(1, UUID.class), rs.getString(2),
                            rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6), rs.getString(7),
                            rs.getString(8), rs.getString(9), rs.getString(10), rs.getString(11), rs.getBoolean(12)));
        });
        return result;
    }

    @Override
    public List<com.pela.shared.domain.generator.VocabEntry> topicVocabulary(UUID topicId) {
        return jdbc.query("""
                -- K23: topic/cấp theo Topic này (xem publishedLevelVocabulary)
                SELECT DISTINCT v.vocab_id, v.word, v.meaning, v.example_sentence, v.audio_url, t.name, t.cefr_level
                FROM vocabulary v
                JOIN lesson_vocab lv ON lv.vocab_id = v.vocab_id
                JOIN lesson l ON l.lesson_id = lv.lesson_id AND l.status = 'published'
                JOIN topic t ON t.topic_id = l.topic_id
                WHERE l.topic_id = ?
                ORDER BY v.vocab_id
                """, (rs, i) -> new com.pela.shared.domain.generator.VocabEntry(rs.getObject(1, UUID.class),
                rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6),
                rs.getString(7)), topicId);
    }

    @Override
    public List<com.pela.shared.domain.generator.VocabEntry> entries(Collection<UUID> vocabIds) {
        if (vocabIds.isEmpty()) {
            return List.of();
        }
        return jdbc.query("""
                SELECT vocab_id, word, meaning, example_sentence, audio_url, topic, cefr_level FROM vocabulary
                WHERE vocab_id = ANY (?) ORDER BY vocab_id
                """, ps -> ps.setArray(1, ps.getConnection().createArrayOf("uuid", vocabIds.toArray())),
                (rs, i) -> new com.pela.shared.domain.generator.VocabEntry(rs.getObject(1, UUID.class), rs.getString(2),
                        rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6), rs.getString(7)));
    }

    @Override
    public List<com.pela.shared.domain.generator.VocabEntry> entriesVisibleTo(UUID userId, Collection<UUID> vocabIds) {
        return jdbc.query("""
                SELECT vocab_id, word, meaning, example_sentence, audio_url, topic, cefr_level FROM vocabulary
                WHERE vocab_id = ANY (?) AND (owner_user_id IS NULL OR owner_user_id = ?) ORDER BY vocab_id
                """, ps -> {
                    ps.setArray(1, ps.getConnection().createArrayOf("uuid", vocabIds.toArray()));
                    ps.setObject(2, userId);
                }, (rs, i) -> new com.pela.shared.domain.generator.VocabEntry(rs.getObject(1, UUID.class),
                        rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6),
                        rs.getString(7)));
    }

    @Override
    public List<WordDetail> wordDetails(UUID userId, Collection<UUID> vocabIds) {
        return jdbc.query("""
                SELECT vocab_id, ipa, part_of_speech, example_sentence, example_meaning FROM vocabulary
                WHERE vocab_id = ANY (?) AND (owner_user_id IS NULL OR owner_user_id = ?)
                """, ps -> {
                    ps.setArray(1, ps.getConnection().createArrayOf("uuid", vocabIds.toArray()));
                    ps.setObject(2, userId);
                }, (rs, i) -> new WordDetail(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                        rs.getString(4), rs.getString(5)));
    }

    @Override
    public List<UUID> learnedLessonVocabIds(UUID userId) {
        return jdbc.queryForList("""
                SELECT DISTINCT lv.vocab_id FROM lesson_vocab lv
                JOIN lesson_progress lp ON lp.lesson_id = lv.lesson_id AND lp.user_id = ? AND lp.status = 'completed'
                ORDER BY lv.vocab_id
                """, UUID.class, userId);
    }

    @Override
    public List<UUID> publishedLevelVocabIds(String cefrLevel) {
        return jdbc.queryForList("""
                SELECT DISTINCT lv.vocab_id FROM lesson_vocab lv
                JOIN lesson l ON l.lesson_id = lv.lesson_id AND l.status = 'published'
                JOIN topic t ON t.topic_id = l.topic_id AND t.status = 'published'
                WHERE t.cefr_level = ?
                """, UUID.class, cefrLevel);
    }

    @Override
    public List<UUID> topicVocabularyIds(UUID topicId) {
        return jdbc.queryForList("""
                SELECT DISTINCT lv.vocab_id FROM lesson_vocab lv
                JOIN lesson l ON l.lesson_id = lv.lesson_id
                WHERE l.topic_id = ?
                """, UUID.class, topicId);
    }
}
