package com.pela.roadmap.application.usecase;

import com.pela.roadmap.application.port.in.RoadmapDrafts.Issue;
import com.pela.roadmap.application.port.in.RoadmapDrafts.LessonDraft;
import com.pela.roadmap.application.port.in.RoadmapDrafts.TopicDraft;
import com.pela.roadmap.application.port.in.RoadmapDrafts.WordDraft;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Quy tắc nội dung của bản xem trước (UC-18 E2): trình độ, độ dài trường, số từ mỗi Topic trong [min, max], Lesson
 * đánh số liền 1..n, từ không trùng trong Topic, URL ảnh/audio là http(s). Đối chiếu dữ liệu đã có qua {@link Existing}.
 */
public final class RoadmapDraftValidator {

    static final Set<String> LEVELS = Set.of("A1", "A2", "B1", "B2", "C1", "C2");
    static final int NAME_MAX = 100;
    static final int WORD_MAX = 100;
    static final int POS_MAX = 20;
    static final int IPA_MAX = 100;
    static final int TEXT_MAX = 1000;
    static final int URL_MAX = 255;

    /** Khoá dạng "A1|family", "A1|3", "A1|mother" (chữ thường). */
    public record Existing(Set<String> topicNames, Set<String> topicOrders, Set<String> words) {
    }

    private RoadmapDraftValidator() {
    }

    public static List<Issue> validate(List<TopicDraft> topics, int minWords, int maxWords, Existing existing) {
        List<Issue> issues = new ArrayList<>();
        if (topics == null || topics.isEmpty()) {
            issues.add(new Issue(null, null, null, "NO_TOPICS", "Preview has no topics", "error"));
            return issues;
        }
        Set<String> names = new HashSet<>();
        Map<String, Integer> orders = new HashMap<>();
        Map<String, Integer> wordsInFile = new HashMap<>();
        for (int t = 0; t < topics.size(); t++) {
            TopicDraft topic = topics.get(t);
            String level = topic.cefrLevel() == null ? "" : topic.cefrLevel().toUpperCase(Locale.ROOT);
            if (!LEVELS.contains(level)) {
                issues.add(error(firstRow(topic), t, "cefr_level", "INVALID_LEVEL", "Unknown CEFR level"));
            }
            String name = topic.name() == null ? "" : topic.name().strip();
            if (name.isEmpty() || name.length() > NAME_MAX) {
                issues.add(error(firstRow(topic), t, "topic", "INVALID_TOPIC_NAME",
                        "Topic name must be 1.." + NAME_MAX + " characters"));
            }
            String key = level + "|" + name.toLowerCase(Locale.ROOT);
            if (!names.add(key)) {
                issues.add(error(firstRow(topic), t, "topic", "DUPLICATE_TOPIC", "Topic appears twice in preview"));
            }
            if (existing.topicNames().contains(key)) {
                issues.add(error(firstRow(topic), t, "topic", "TOPIC_EXISTS", "Topic already exists at this level"));
            }
            if (topic.orderIndex() != null) {
                String orderKey = level + "|" + topic.orderIndex();
                if (topic.orderIndex() < 1) {
                    issues.add(error(firstRow(topic), t, "topic_order", "INVALID_NUMBER", "Must be >= 1"));
                } else if (existing.topicOrders().contains(orderKey) || orders.putIfAbsent(orderKey, t) != null) {
                    issues.add(error(firstRow(topic), t, "topic_order", "TOPIC_ORDER_TAKEN",
                            "topic_order is already used at this level"));
                }
            }
            List<LessonDraft> lessons = topic.lessons() == null ? List.of() : topic.lessons();
            int total = 0;
            for (int l = 0; l < lessons.size(); l++) {
                LessonDraft lesson = lessons.get(l);
                if (lesson.orderIndex() != l + 1) {
                    issues.add(error(firstRow(topic), t, "lesson_order", "LESSON_ORDER_GAP",
                            "Lessons must be numbered 1.." + lessons.size() + " without gaps"));
                    break;
                }
            }
            Set<String> wordsInTopic = new HashSet<>();
            for (LessonDraft lesson : lessons) {
                List<WordDraft> words = lesson.words() == null ? List.of() : lesson.words();
                if (words.isEmpty()) {
                    issues.add(error(firstRow(topic), t, "lesson_order", "EMPTY_LESSON", "Lesson has no words"));
                }
                for (WordDraft w : words) {
                    total++;
                    checkWord(w, t, issues);
                    if (w.word() == null) {
                        continue;
                    }
                    String lower = w.word().strip().toLowerCase(Locale.ROOT);
                    if (!wordsInTopic.add(lower)) {
                        issues.add(error(w.row(), t, "word", "DUPLICATE_WORD", "Word appears twice in this topic"));
                    } else if (wordsInFile.merge(level + "|" + lower, 1, Integer::sum) > 1) {
                        issues.add(warning(w.row(), t, "word", "DUPLICATE_WORD_IN_FILE",
                                "Word also appears in another topic of this level"));
                    }
                    if (existing.words().contains(level + "|" + lower)) {
                        issues.add(warning(w.row(), t, "word", "WORD_EXISTS",
                                "Word already exists in the vocabulary of this level"));
                    }
                }
            }
            if (total < minWords || total > maxWords) {
                issues.add(error(firstRow(topic), t, null, "TOPIC_WORD_COUNT",
                        "Topic must have " + minWords + ".." + maxWords + " words, has " + total));
            }
        }
        return issues;
    }

    private static void checkWord(WordDraft w, int t, List<Issue> issues) {
        length(w.word(), true, WORD_MAX, "word", w.row(), t, issues);
        length(w.meaning(), true, TEXT_MAX, "meaning", w.row(), t, issues);
        length(w.partOfSpeech(), false, POS_MAX, "part_of_speech", w.row(), t, issues);
        length(w.ipa(), false, IPA_MAX, "ipa", w.row(), t, issues);
        length(w.exampleSentence(), false, TEXT_MAX, "example_sentence", w.row(), t, issues);
        length(w.exampleMeaning(), false, TEXT_MAX, "example_meaning", w.row(), t, issues);
        url(w.imageUrl(), "image_url", w.row(), t, issues);
        url(w.audioUrl(), "audio_url", w.row(), t, issues);
    }

    private static void length(String v, boolean required, int max, String column, Integer row, int t,
            List<Issue> issues) {
        if (v == null || v.isBlank()) {
            if (required) {
                issues.add(error(row, t, column, "REQUIRED", "Value is required"));
            }
        } else if (v.strip().length() > max) {
            issues.add(error(row, t, column, "TOO_LONG", "At most " + max + " characters"));
        }
    }

    private static void url(String v, String column, Integer row, int t, List<Issue> issues) {
        if (v == null || v.isBlank()) {
            return;
        }
        String s = v.strip();
        if (s.length() > URL_MAX || !(s.startsWith("https://") || s.startsWith("http://"))) {
            issues.add(error(row, t, column, "INVALID_URL", "Must be an http(s) URL of at most " + URL_MAX
                    + " characters"));
        }
    }

    private static Integer firstRow(TopicDraft topic) {
        if (topic.lessons() == null) {
            return null;
        }
        return topic.lessons().stream().flatMap(l -> l.words() == null ? java.util.stream.Stream.empty()
                : l.words().stream()).map(WordDraft::row).filter(java.util.Objects::nonNull).findFirst().orElse(null);
    }

    private static Issue error(Integer row, int t, String column, String code, String message) {
        return new Issue(row, t, column, code, message, "error");
    }

    private static Issue warning(Integer row, int t, String column, String code, String message) {
        return new Issue(row, t, column, code, message, "warning");
    }
}
