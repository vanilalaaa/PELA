package com.pela.roadmap;

import static org.assertj.core.api.Assertions.assertThat;

import com.pela.roadmap.application.port.in.RoadmapDrafts.LessonDraft;
import com.pela.roadmap.application.port.in.RoadmapDrafts.TopicDraft;
import com.pela.roadmap.application.port.in.RoadmapDrafts.WordDraft;
import com.pela.roadmap.application.port.in.RoadmapImportUseCase;
import com.pela.roadmap.application.port.in.VocabularyCatalogUseCase;
import com.pela.shared.domain.generator.VocabEntry;
import com.pela.srs.application.port.in.GraduateTopicVocabularyUseCase;
import com.pela.support.PostgresIntegrationTest;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.junit.jupiter.Testcontainers;

/** K23: từ có sẵn được dùng lại theo (lower(trim(word)), part_of_speech) khi lưu lộ trình. */
@SpringBootTest
@Testcontainers(disabledWithoutDocker = true)
class RoadmapWordReuseIT extends PostgresIntegrationTest {

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    RoadmapImportUseCase imports;

    @Autowired
    VocabularyCatalogUseCase catalog;

    @Autowired
    GraduateTopicVocabularyUseCase graduation;

    String tag;
    UUID existing;

    @BeforeEach
    void setUp() {
        tag = UUID.randomUUID().toString().substring(0, 8);
        existing = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO vocabulary (vocab_id, word, meaning, part_of_speech, topic, cefr_level)
                VALUES (?, ?, 'mẹ', 'noun', 'Old topic', 'A1')
                """, existing, "Mother" + tag);
    }

    UUID saveA2Topic() {
        List<WordDraft> words = new ArrayList<>();
        words.add(new WordDraft(2, "  mother" + tag + " ", "Noun", null, "người mẹ", null, null, null, null));
        for (int i = 1; i < 20; i++) {
            words.add(new WordDraft(i + 2, "reuse" + i + tag, "noun", null, "nghĩa " + i, null, null, null, null));
        }
        UUID topic = imports.saveDrafts(List.of(new TopicDraft("A2", "Reuse " + tag, null,
                List.of(new LessonDraft(1, words))))).getFirst();
        jdbc.update("UPDATE topic SET status = 'published' WHERE topic_id = ?", topic);
        jdbc.update("UPDATE lesson SET status = 'published' WHERE topic_id = ?", topic);
        return topic;
    }

    @Test
    void existingWordIsReusedWithoutChangingItsLevelOrMeaning() {
        UUID topic = saveA2Topic();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM vocabulary WHERE lower(word) = ?", Integer.class,
                "mother" + tag)).isEqualTo(1);
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM lesson_vocab lv JOIN lesson l ON l.lesson_id = lv.lesson_id
                WHERE l.topic_id = ? AND lv.vocab_id = ?
                """, Integer.class, topic, existing)).isEqualTo(1);
        Map<String, Object> row = jdbc.queryForMap("SELECT cefr_level, meaning FROM vocabulary WHERE vocab_id = ?",
                existing);
        assertThat(row).containsEntry("cefr_level", "A1").containsEntry("meaning", "mẹ");
        // Số từ của Topic tính cả từ dùng lại
        assertThat(catalog.topicVocabularyIds(topic)).hasSize(20).contains(existing);
    }

    @Test
    void reusedWordJoinsTheDistractorGroupOfTheTopicLevel() {
        UUID topic = saveA2Topic();
        String topicName = "Reuse " + tag;
        VocabEntry reused = catalog.levelVocabulary("A2").stream().filter(v -> v.vocabId().equals(existing))
                .findFirst().orElseThrow();
        // Nhóm nhiễu theo Topic/cấp qua lesson_vocab, không theo vocabulary.cefr_level / vocabulary.topic
        assertThat(reused.cefrLevel()).isEqualTo("A2");
        assertThat(reused.topic()).isEqualTo(topicName);
        assertThat(catalog.levelVocabulary("A1")).noneMatch(v -> v.vocabId().equals(existing));
        assertThat(topic).isNotNull();
    }

    @Test
    void graduatingTopicKeepsExistingReviewCardUntouched() {
        UUID topic = saveA2Topic();
        UUID user = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", user, "reuse-" + user + "@example.test");
        jdbc.update("""
                INSERT INTO review_card (user_id, vocab_id, easiness_factor, interval_days, repetition_count,
                                         next_review_date, status, in_pool)
                VALUES (?, ?, 2.10, 12, 4, current_date + 12, 'review', true)
                """, user, existing);
        var result = graduation.graduate(user, topic);
        assertThat(result.added()).isEqualTo(19);
        assertThat(result.alreadyInPool()).isEqualTo(1);
        Map<String, Object> card = jdbc.queryForMap("""
                SELECT easiness_factor, interval_days, repetition_count, status, next_review_date - current_date AS due
                FROM review_card WHERE user_id = ? AND vocab_id = ?
                """, user, existing);
        assertThat((BigDecimal) card.get("easiness_factor")).isEqualByComparingTo("2.10");
        assertThat(card).containsEntry("interval_days", 12).containsEntry("repetition_count", 4)
                .containsEntry("status", "review").containsEntry("due", 12);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM review_card WHERE user_id = ? AND vocab_id = ?",
                Integer.class, user, existing)).isEqualTo(1);
        // Gọi lại: không thêm, không đổi
        assertThat(graduation.graduate(user, topic).added()).isZero();
    }
}
