package com.pela.support;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;

/** Tạo nhanh Topic + Lesson đã phát hành kèm từ vựng cho test tích hợp. */
public final class LearningContentFixture {

    private LearningContentFixture() {
    }

    /** Tạo một Topic ở {@code level} với {@code words} từ (một Lesson). Trả topic_id. */
    public static UUID publishedTopic(JdbcTemplate jdbc, String level, int words) {
        UUID topic = UUID.randomUUID();
        UUID lesson = UUID.randomUUID();
        Integer order = jdbc.queryForObject("SELECT COALESCE(max(order_index), 0) + 1 FROM topic WHERE cefr_level = ?",
                Integer.class, level);
        jdbc.update("INSERT INTO topic (topic_id, cefr_level, name, order_index, status) VALUES (?, ?, ?, ?, 'published')",
                topic, level, "IT " + level + " " + topic.toString().substring(0, 6), order);
        jdbc.update("INSERT INTO lesson (lesson_id, topic_id, order_index, new_word_count, status) VALUES (?, ?, 1, ?, 'published')",
                lesson, topic, words);
        for (int i = 0; i < words; i++) {
            UUID vocab = UUID.randomUUID();
            String word = "w" + level.toLowerCase() + letters(i) + tag(topic);
            jdbc.update("""
                    INSERT INTO vocabulary (vocab_id, word, meaning, example_sentence, cefr_level)
                    VALUES (?, ?, ?, ?, ?)
                    """, vocab, word, "nghia " + word, "I like the " + word + " very much.", level);
            jdbc.update("INSERT INTO lesson_vocab (lesson_id, vocab_id, is_new_word) VALUES (?, ?, true)", lesson, vocab);
        }
        return topic;
    }

    /** Thêm Lesson thứ {@code order} với {@code words} từ mới vào Topic có sẵn. Trả lesson_id. */
    public static UUID addLesson(JdbcTemplate jdbc, UUID topic, int order, int words) {
        UUID lesson = UUID.randomUUID();
        String level = jdbc.queryForObject("SELECT cefr_level FROM topic WHERE topic_id = ?", String.class, topic);
        jdbc.update("INSERT INTO lesson (lesson_id, topic_id, order_index, new_word_count, status) VALUES (?, ?, ?, ?, 'published')",
                lesson, topic, order, words);
        for (int i = 0; i < words; i++) {
            UUID vocab = UUID.randomUUID();
            String word = "l" + order + letters(i) + tag(lesson);
            jdbc.update("INSERT INTO vocabulary (vocab_id, word, meaning, example_sentence, cefr_level) VALUES (?, ?, ?, ?, ?)",
                    vocab, word, "nghia " + word, "We need the " + word + " today.", level);
            jdbc.update("INSERT INTO lesson_vocab (lesson_id, vocab_id, is_new_word) VALUES (?, ?, true)", lesson, vocab);
        }
        return lesson;
    }

    /** 8 chữ cái suy từ id để từ của các Topic test không trùng nhau (uq_vocab_curated). */
    private static String tag(UUID id) {
        StringBuilder sb = new StringBuilder();
        for (char c : id.toString().replace("-", "").substring(0, 8).toCharArray()) {
            sb.append((char) ('a' + Character.digit(c, 16)));
        }
        return sb.toString();
    }

    private static String letters(int i) {
        StringBuilder sb = new StringBuilder();
        int n = i;
        do {
            sb.append((char) ('a' + n % 26));
            n /= 26;
        } while (n > 0);
        return sb.toString();
    }
}
