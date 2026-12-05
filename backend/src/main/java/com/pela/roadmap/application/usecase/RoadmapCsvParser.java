package com.pela.roadmap.application.usecase;

import com.pela.roadmap.application.port.in.RoadmapDrafts.Issue;
import com.pela.roadmap.application.port.in.RoadmapDrafts.LessonDraft;
import com.pela.roadmap.application.port.in.RoadmapDrafts.Parsed;
import com.pela.roadmap.application.port.in.RoadmapDrafts.TopicDraft;
import com.pela.roadmap.application.port.in.RoadmapDrafts.WordDraft;
import com.pela.shared.domain.text.CsvReader;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

/**
 * Đọc CSV lộ trình theo file mẫu: mỗi dòng một từ; gom theo (cefr_level, topic) rồi lesson_order. Chỉ kiểm dạng ô
 * (thiếu cột, số không hợp lệ); quy tắc nội dung ở {@link RoadmapDraftValidator}.
 */
public final class RoadmapCsvParser {

    public static final List<String> COLUMNS = List.of("cefr_level", "topic", "topic_order", "lesson_order", "word",
            "part_of_speech", "ipa", "meaning", "example_sentence", "example_meaning", "image_url", "audio_url");
    static final List<String> REQUIRED = List.of("cefr_level", "topic", "lesson_order", "word", "meaning");

    private RoadmapCsvParser() {
    }

    public static Parsed parse(String csv) {
        List<Issue> issues = new ArrayList<>();
        List<CsvReader.Record> records;
        try {
            records = CsvReader.read(csv);
        } catch (CsvReader.CsvFormatException e) {
            issues.add(new Issue(null, null, null, "CSV_MALFORMED", e.getMessage(), "error"));
            return new Parsed(false, List.of(), issues);
        }
        if (records.isEmpty()) {
            issues.add(new Issue(null, null, null, "CSV_EMPTY", "File has no header", "error"));
            return new Parsed(false, List.of(), issues);
        }
        Map<String, Integer> index = new HashMap<>();
        List<String> header = records.getFirst().cells();
        for (int i = 0; i < header.size(); i++) {
            index.put(header.get(i).strip().toLowerCase(Locale.ROOT), i);
        }
        for (String column : REQUIRED) {
            if (!index.containsKey(column)) {
                issues.add(new Issue(1, null, column, "MISSING_COLUMN", "Missing column " + column, "error"));
            }
        }
        if (!issues.isEmpty()) {
            return new Parsed(false, List.of(), issues);
        }

        record Key(String level, String name) {
        }
        Map<Key, Integer> topicOrder = new LinkedHashMap<>();
        Map<Key, TreeMap<Integer, List<WordDraft>>> lessons = new LinkedHashMap<>();
        for (CsvReader.Record r : records.subList(1, records.size())) {
            int row = r.lineNumber();
            String level = cell(r, index, "cefr_level");
            String topic = cell(r, index, "topic");
            if (level == null || topic == null) {
                issues.add(new Issue(row, null, level == null ? "cefr_level" : "topic", "REQUIRED",
                        "Value is required", "error"));
                continue;
            }
            Integer lessonOrder = integer(r, index, "lesson_order", row, issues);
            if (lessonOrder == null) {
                if (cell(r, index, "lesson_order") == null) {
                    issues.add(new Issue(row, null, "lesson_order", "REQUIRED", "Value is required", "error"));
                }
                continue;
            }
            Key key = new Key(level.toUpperCase(Locale.ROOT), topic);
            Integer order = integer(r, index, "topic_order", row, issues);
            if (order != null) {
                Integer previous = topicOrder.get(key);
                if (previous != null && !previous.equals(order)) {
                    issues.add(new Issue(row, null, "topic_order", "TOPIC_ORDER_MISMATCH",
                            "Rows of the same topic have different topic_order", "error"));
                }
                topicOrder.putIfAbsent(key, order);
            }
            lessons.computeIfAbsent(key, k -> new TreeMap<>()).computeIfAbsent(lessonOrder, k -> new ArrayList<>())
                    .add(new WordDraft(row, cell(r, index, "word"), cell(r, index, "part_of_speech"),
                            cell(r, index, "ipa"), cell(r, index, "meaning"), cell(r, index, "example_sentence"),
                            cell(r, index, "example_meaning"), cell(r, index, "image_url"),
                            cell(r, index, "audio_url")));
        }
        List<TopicDraft> topics = new ArrayList<>();
        lessons.forEach((key, byOrder) -> topics.add(new TopicDraft(key.level(), key.name(), topicOrder.get(key),
                byOrder.entrySet().stream().map(e -> new LessonDraft(e.getKey(), List.copyOf(e.getValue())))
                        .toList())));
        return new Parsed(true, topics, issues);
    }

    private static String cell(CsvReader.Record r, Map<String, Integer> index, String column) {
        Integer i = index.get(column);
        if (i == null || i >= r.cells().size()) {
            return null;
        }
        String v = r.cells().get(i).strip();
        return v.isEmpty() ? null : v;
    }

    private static Integer integer(CsvReader.Record r, Map<String, Integer> index, String column, int row,
            List<Issue> issues) {
        String v = cell(r, index, column);
        if (v == null) {
            return null;
        }
        try {
            int n = Integer.parseInt(v);
            if (n >= 1) {
                return n;
            }
        } catch (NumberFormatException ignored) {
            // báo lỗi bên dưới
        }
        issues.add(new Issue(row, null, column, "INVALID_NUMBER", "Must be a whole number >= 1", "error"));
        return null;
    }
}
