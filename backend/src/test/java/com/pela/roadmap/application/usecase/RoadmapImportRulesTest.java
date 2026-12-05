package com.pela.roadmap.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;

import com.pela.roadmap.application.port.in.RoadmapDrafts.Issue;
import com.pela.roadmap.application.port.in.RoadmapDrafts.LessonDraft;
import com.pela.roadmap.application.port.in.RoadmapDrafts.Parsed;
import com.pela.roadmap.application.port.in.RoadmapDrafts.TopicDraft;
import com.pela.roadmap.application.port.in.RoadmapDrafts.WordDraft;
import com.pela.roadmap.application.usecase.RoadmapDraftValidator.Existing;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

/** UC-18 E2: đọc CSV lộ trình và quy tắc bản xem trước. */
class RoadmapImportRulesTest {

    static final String HEADER = String.join(",", RoadmapCsvParser.COLUMNS) + "\n";
    static final Existing NONE = new Existing(Set.of(), Set.of(), Set.of());

    static String csv(int words) {
        StringBuilder sb = new StringBuilder(HEADER);
        for (int i = 0; i < words; i++) {
            sb.append("a1,Family,,").append(i < words / 2 ? 1 : 2).append(",word").append(i)
                    .append(",noun,,nghĩa ").append(i).append(",\"Hi, word").append(i).append("\",,,\n");
        }
        return sb.toString();
    }

    static List<String> codes(List<Issue> issues) {
        return issues.stream().map(Issue::code).toList();
    }

    @Test
    void groupsRowsByTopicAndLessonAndNormalizesLevel() {
        Parsed p = RoadmapCsvParser.parse(csv(20));
        assertThat(p.headerValid()).isTrue();
        assertThat(p.issues()).isEmpty();
        assertThat(p.topics()).hasSize(1);
        TopicDraft t = p.topics().getFirst();
        assertThat(t.cefrLevel()).isEqualTo("A1");
        assertThat(t.orderIndex()).isNull();
        assertThat(t.lessons()).extracting(LessonDraft::orderIndex).containsExactly(1, 2);
        assertThat(t.lessons().getFirst().words()).hasSize(10);
        assertThat(t.lessons().getFirst().words().getFirst().exampleSentence()).isEqualTo("Hi, word0");
        assertThat(t.lessons().getFirst().words().getFirst().row()).isEqualTo(2);
        assertThat(RoadmapDraftValidator.validate(p.topics(), 20, 30, NONE)).isEmpty();
    }

    @Test
    void missingColumnsRejectTheHeader() {
        Parsed p = RoadmapCsvParser.parse("cefr_level,topic,word\nA1,Family,mother\n");
        assertThat(p.headerValid()).isFalse();
        assertThat(codes(p.issues())).containsOnly("MISSING_COLUMN");
    }

    @Test
    void reportsBadNumbersAndConflictingTopicOrder() {
        Parsed p = RoadmapCsvParser.parse(HEADER + "A1,Family,1,x,mother,,,mẹ,,,,\nA1,Family,1,1,father,,,bố,,,,\n"
                + "A1,Family,2,1,son,,,con trai,,,,\n");
        assertThat(codes(p.issues())).containsExactly("INVALID_NUMBER", "TOPIC_ORDER_MISMATCH");
        assertThat(p.topics().getFirst().lessons().getFirst().words()).hasSize(2);
    }

    @Test
    void wordCountMustBeWithinLimits() {
        assertThat(codes(RoadmapDraftValidator.validate(RoadmapCsvParser.parse(csv(19)).topics(), 20, 30, NONE)))
                .containsExactly("TOPIC_WORD_COUNT");
        assertThat(codes(RoadmapDraftValidator.validate(RoadmapCsvParser.parse(csv(31)).topics(), 20, 30, NONE)))
                .containsExactly("TOPIC_WORD_COUNT");
        assertThat(RoadmapDraftValidator.validate(RoadmapCsvParser.parse(csv(30)).topics(), 20, 30, NONE)).isEmpty();
    }

    @Test
    void detectsDuplicatesGapsUrlsAndExistingData() {
        List<WordDraft> words = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            words.add(new WordDraft(i + 2, "w" + i, null, null, "m", null, null, null, null));
        }
        words.set(1, new WordDraft(3, "W0", null, null, "m", null, null, "ftp://x", null));
        TopicDraft topic = new TopicDraft("A1", "Family", 3, List.of(new LessonDraft(2, words)));
        Existing existing = new Existing(Set.of("A1|family"), Set.of("A1|3"), Set.of("A1|w5"));
        List<Issue> issues = RoadmapDraftValidator.validate(List.of(topic), 20, 30, existing);
        assertThat(codes(issues)).contains("TOPIC_EXISTS", "TOPIC_ORDER_TAKEN", "LESSON_ORDER_GAP", "DUPLICATE_WORD",
                "INVALID_URL", "WORD_EXISTS");
        assertThat(issues.stream().filter(i -> i.code().equals("WORD_EXISTS")).findFirst().orElseThrow().blocking())
                .isFalse();
        assertThat(issues.stream().filter(i -> i.code().equals("DUPLICATE_WORD")).findFirst().orElseThrow().row())
                .isEqualTo(3);
    }

    @Test
    void sameWordInTwoTopicsOfOneLevelIsOnlyAWarning() {
        List<TopicDraft> topics = new ArrayList<>(RoadmapCsvParser.parse(csv(20)).topics());
        TopicDraft first = topics.getFirst();
        topics.add(new TopicDraft("A1", "Home", null, first.lessons()));
        List<Issue> issues = RoadmapDraftValidator.validate(topics, 20, 30, NONE);
        assertThat(issues).isNotEmpty().allMatch(i -> i.code().equals("DUPLICATE_WORD_IN_FILE") && !i.blocking());
    }
}
