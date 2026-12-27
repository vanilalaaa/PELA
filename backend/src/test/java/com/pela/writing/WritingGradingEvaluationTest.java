package com.pela.writing;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.platform.adapter.out.gemini.GeminiLlmAdapter;
import com.pela.shared.application.port.out.AiCallException;
import com.pela.shared.application.port.out.PromptTemplatePort;
import com.pela.shared.application.port.out.PromptTemplatePort.PromptTemplate;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.writing.application.usecase.GradingResponse;
import com.pela.writing.domain.TextAnalysis;
import com.pela.writing.domain.TextAnalysis.Sentence;
import com.pela.writing.domain.WritingGrading;
import com.pela.writing.domain.WritingGrading.AiIssue;
import com.pela.writing.domain.WritingGrading.IssueCategory;
import com.pela.writing.domain.WritingGrading.LocatedIssue;
import jakarta.validation.Validation;
import java.io.IOException;
import java.io.InputStream;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.Duration;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Properties;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * PER-2: đo Precision/Recall theo loại lỗi và tỉ lệ JSON hợp lệ của prompt writing_grading trên bộ câu có chú thích
 * (docs/evaluation/writing-grading). Gọi Gemini thật — chỉ chạy bằng {@code ./gradlew externalTest}. Không in key, không
 * log nội dung câu; kết quả ghi vào build/evaluation.
 *
 * <p>Chỉ dùng câu đã có người rà ({@code reviewed = 1}). Câu đã gọi AI được giữ trong {@code writing-grading-cache.jsonl} nên
 * chạy lại là làm tiếp, không gọi lại: chia lô bằng {@code WRITING_EVAL_BATCH} (số lượt gọi mới mỗi lần chạy), nghỉ giữa các
 * lượt bằng {@code WRITING_EVAL_PAUSE_MS}, gọi song song bằng {@code WRITING_EVAL_PARALLEL}. Lỗi mạng hay hạn mức được thử lại có giãn cách; hết hạn mức ngày thì dừng.
 */
@Tag("external")
class WritingGradingEvaluationTest {

    private static final String BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
    static final Map<Integer, Path> MIGRATIONS = Map.of(
            3, Path.of("../db/migrations/V8__writing_grading_prompt_v3.sql"),
            4, Path.of("../db/migrations/V38__writing_grading_prompt_v4.sql"));
    static final Path TEST_SET = Path.of("../docs/evaluation/writing-grading/dataset.csv");
    /** Bài dài do AI soạn, không có đáp án: chỉ đọc độ trễ, không đọc Precision/Recall. */
    static final Path LATENCY_SET = Path.of("../docs/evaluation/writing-grading/latency-essays.csv");
    static final Path DEV_SET = Path.of("../docs/evaluation/writing-grading/dev-set.csv");
    private static final List<IssueCategory> REPORTED = List.of(IssueCategory.GRAMMAR, IssueCategory.SPELLING,
            IssueCategory.WORD_CHOICE, IssueCategory.REPETITION, IssueCategory.PUNCTUATION);
    /** PER-2 chỉ kết luận được với bộ ≥ 100 câu. */
    private static final int MIN_SENTENCES_FOR_VERDICT = 100;

    record Expected(IssueCategory category, String original) {
    }

    /** @param reviewed "1" = người đã rà, "x" = bỏ, trống = chưa rà */
    record Row(String id, String sentence, List<Expected> expected, String reviewed) {

        boolean usable() {
            return "1".equals(reviewed);
        }
    }

    /** Kết quả một lần gọi AI, đã định vị; lưu lại để lần chạy sau dùng tiếp. */
    record Prediction(String key, String status, List<Found> issues, long latencyMs) {
    }

    record Found(IssueCategory category, String original, int start, int end) {
    }

    /** Hết hạn mức ngày hoặc đủ số lượt của lô: dừng gọi, lần sau chạy tiếp. */
    private static final class StopCalling extends RuntimeException {
        private static final long serialVersionUID = 1L;
    }

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final int[] BACKOFF_SECONDS = {5, 15, 45};

    /** Đếm cho một loại lỗi. */
    static final class Tally {
        int predicted;
        int predictedCorrect;
        int expected;
        int expectedFound;

        double precision() {
            return predicted == 0 ? Double.NaN : (double) predictedCorrect / predicted;
        }

        double recall() {
            return expected == 0 ? Double.NaN : (double) expectedFound / expected;
        }
    }

    @Test
    void evaluateWritingGradingPrompt() throws IOException {
        String apiKey = config("GEMINI_API_KEY", null);
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("GEMINI_API_KEY is not set (environment or backend/.env)");
        }
        String level = config("WRITING_EVAL_LEVEL", "B1");
        int version = Integer.parseInt(config("WRITING_EVAL_PROMPT_VERSION", "4"));
        // Bộ dev chỉ để chỉnh prompt, không kết luận PER-2, nên được dùng cả câu chưa có người rà
        String set = config("WRITING_EVAL_SET", "test");
        boolean dev = !"test".equals(set);
        // v4 chạy thật với LOW (V39); "default" = không gửi mức suy nghĩ
        String requested = config("WRITING_EVAL_THINKING", version == 4 ? "LOW" : "default");
        String thinking = "default".equals(requested) ? "" : requested;
        Path out = Path.of("build", "evaluation", "writing-grading-v" + version + (dev ? "-" + set : "")
                + (thinking.isEmpty() ? "" : "-" + thinking.toLowerCase(Locale.ROOT)));
        List<Row> all = "latency".equals(set) ? readDataset(LATENCY_SET) : "dev-essay".equals(set) ? essays(readDataset(DEV_SET)) : readDataset(dev ? DEV_SET : TEST_SET);
        List<Row> rows = dev ? all : all.stream().filter(Row::usable).toList();
        System.out.println("PER-2 dataset: " + all.size() + " rows, reviewed " + rows.size() + ", dropped "
                + all.stream().filter(r -> "x".equals(r.reviewed())).count());
        Assumptions.assumeFalse(rows.isEmpty(), "No reviewed rows (reviewed = 1) in the dataset: nothing to measure");
        String model = config("GEMINI_TEXT_MODEL", "gemini-3.8-flash");
        int batch = Integer.parseInt(config("WRITING_EVAL_BATCH", String.valueOf(Integer.MAX_VALUE)));
        long pauseMillis = Long.parseLong(config("WRITING_EVAL_PAUSE_MS", "0"));
        Files.createDirectories(out);
        Path cacheFile = out.resolve("writing-grading-cache.jsonl");
        Map<String, Prediction> cache = readCache(cacheFile);
        PromptTemplate migrated = promptFromMigration(version);
        PromptTemplate template = thinking.isEmpty() ? migrated : new PromptTemplate(migrated.name(), version,
                migrated.systemText(), migrated.body(), migrated.responseSchema(), migrated.temperature(), thinking);
        GeminiLlmAdapter llm = adapter(apiKey, template);
        // Sửa prompt thì không dùng lại câu trả lời của bản trước
        String prefix = String.join("|", config("GEMINI_BASE_URL", ""), model, "v" + version,
                Integer.toHexString((template.systemText() + template.body()).hashCode()), level, thinking, "");
        int parallel = Integer.parseInt(config("WRITING_EVAL_PARALLEL", "1"));
        Map<String, AiCallException> failed = new ConcurrentHashMap<>();
        AtomicBoolean stopped = new AtomicBoolean();
        try (ExecutorService pool = Executors.newFixedThreadPool(parallel)) {
            rows.stream().filter(r -> !cache.containsKey(prefix + r.sentence())).limit(batch).forEach(r -> pool.submit(() -> {
                if (stopped.get()) {
                    return;
                }
                try {
                    Prediction p = predict(llm, prefix + r.sentence(), r, level);
                    synchronized (cache) {
                        cache.put(p.key(), p);
                        Files.writeString(cacheFile, JSON.writeValueAsString(p) + "\n", StandardCharsets.UTF_8,
                                StandardOpenOption.CREATE, StandardOpenOption.APPEND);
                    }
                    sleep(pauseMillis);
                } catch (StopCalling e) {
                    stopped.set(true);
                } catch (AiCallException e) {
                    failed.put(r.id(), e);
                } catch (IOException e) {
                    throw new UncheckedIOException(e);
                }
            }));
        }
        int pending = 0;

        Map<IssueCategory, Tally> tallies = new EnumMap<>(IssueCategory.class);
        REPORTED.forEach(c -> tallies.put(c, new Tally()));
        Map<String, Integer> errors = new HashMap<>();
        int valid = 0;
        int invalidJson = 0;
        List<Long> latencies = new ArrayList<>();
        List<String> details = new ArrayList<>();
        details.add("row,status,expected_issues,predicted_issues,predicted_spans,latency_ms");

        for (int i = 0; i < rows.size(); i++) {
            Row row = rows.get(i);
            Prediction prediction = cache.get(prefix + row.sentence());
            if (prediction == null) {
                pending++;
                if (failed.containsKey(row.id())) {
                    String kind = failed.get(row.id()).kind().name();
                    errors.merge(kind, 1, Integer::sum);
                    details.add(csv(row.id(), kind, format(row.expected()), "", "", ""));
                }
                continue;
            }
            if (!"ok".equals(prediction.status())) {
                if (prediction.status().equals(AiCallException.Kind.INVALID_JSON.name())) {
                    invalidJson++;
                } else {
                    errors.merge(prediction.status(), 1, Integer::sum);
                }
                details.add(csv(row.id(), prediction.status(), format(row.expected()), "", "", prediction.latencyMs()));
                continue;
            }
            valid++;
            List<Found> predicted = prediction.issues();
            score(row, predicted, tallies);
            details.add(csv(row.id(), "ok", format(row.expected()), predicted.stream()
                    .map(p -> p.category().dbValue() + ":" + p.original())
                    .collect(Collectors.joining("|")), predicted.stream()
                    .map(p -> p.start() + "-" + p.end())
                    .collect(Collectors.joining("|")), prediction.latencyMs()));
            latencies.add(prediction.latencyMs());
        }

        int counted = valid + invalidJson;
        double validJsonRate = counted == 0 ? Double.NaN : (double) valid / counted;
        Tally overall = new Tally();
        List<String> results = new ArrayList<>();
        results.add("category,expected,predicted,expected_found,predicted_correct,precision,recall");
        for (IssueCategory c : REPORTED) {
            Tally t = tallies.get(c);
            results.add(tallyRow(c.dbValue(), t));
            overall.expected += t.expected;
            overall.expectedFound += t.expectedFound;
            overall.predicted += t.predicted;
            overall.predictedCorrect += t.predictedCorrect;
        }
        results.add(tallyRow("overall", overall));
        results.add("valid_json_rate,%d,%d,,,%s,".formatted(counted, valid, num(validJsonRate)));
        Collections.sort(latencies);
        if (!latencies.isEmpty()) {
            results.add("latency_ms,p50=" + percentile(latencies, 0.5) + ",p95=" + percentile(latencies, 0.95) + ",max="
                    + latencies.getLast() + ",,,");
        }
        errors.forEach((kind, n) -> results.add("error_" + kind.toLowerCase(Locale.ROOT) + "," + n + ",,,,,"));

        Files.write(out.resolve("writing-grading-results.csv"), results, StandardCharsets.UTF_8);
        Files.write(out.resolve("writing-grading-details.csv"), details, StandardCharsets.UTF_8);
        System.out.println("PER-2 writing grading: " + rows.size() + " rows, valid JSON " + valid + "/" + counted
                + ", other errors " + errors + " -> " + out.resolve("writing-grading-results.csv").toAbsolutePath());
        results.forEach(System.out::println);

        if (pending > 0) {
            System.out.println("  NOT FINISHED: " + pending + " sentences left" + (stopped.get() ? " (daily quota exhausted)" : "")
                    + "; run again to continue");
            return;
        }
        if (!dev && rows.size() >= MIN_SENTENCES_FOR_VERDICT) {
            Tally grammar = tallies.get(IssueCategory.GRAMMAR);
            assertThat(validJsonRate).as("valid JSON rate").isGreaterThanOrEqualTo(0.98);
            assertThat(grammar.precision()).as("grammar precision").isGreaterThanOrEqualTo(0.85);
            assertThat(grammar.recall()).as("grammar recall").isGreaterThanOrEqualTo(0.85);
        }
    }

    /** Lỗi mạng, quá tải, hạn mức phút: thử lại có giãn cách. INVALID_JSON không thử lại vì là thứ cần đo. */
    private static Prediction predict(GeminiLlmAdapter llm, String key, Row row, String level) {
        List<Sentence> sentences = TextAnalysis.splitSentences(row.sentence());
        for (int attempt = 0; ; attempt++) {
            long started = System.nanoTime();
            try {
                GradingResponse response = llm.generateJson("writing_grading", vars(row.sentence(), sentences, level),
                        GradingResponse.class, Duration.ofSeconds(60)).value();
                List<LocatedIssue> located = WritingGrading.locate(row.sentence(), sentences, response.issues().stream()
                        .map(x -> new AiIssue(x.sentenceIndex(), x.original(), x.suggestion(), x.category(), x.severity(),
                                x.explanationVi()))
                        .toList());
                // Giữ cả style để lập ma trận nhầm lẫn; score() không tính style
                return new Prediction(key, "ok", located.stream()
                        .map(x -> new Found(x.category(), x.original(), x.start(), x.end())).toList(), millisSince(started));
            } catch (AiCallException e) {
                if (e.kind() == AiCallException.Kind.INVALID_JSON || e.kind() == AiCallException.Kind.SAFETY_BLOCKED) {
                    return new Prediction(key, e.kind().name(), List.of(), millisSince(started));
                }
                if (e.dailyQuotaExhausted()) {
                    throw new StopCalling();
                }
                if (attempt >= BACKOFF_SECONDS.length) {
                    throw e;
                }
                long wait = Duration.ofSeconds(BACKOFF_SECONDS[attempt]).toMillis();
                sleep(Math.max(wait, e.retryAfter().orElse(Duration.ZERO).toMillis()));
            }
        }
    }

    private static long millisSince(long startedNanos) {
        return (System.nanoTime() - startedNanos) / 1_000_000;
    }

    private static long percentile(List<Long> sorted, double p) {
        return sorted.get((int) Math.ceil(p * sorted.size()) - 1);
    }

    private static Map<String, Prediction> readCache(Path file) throws IOException {
        Map<String, Prediction> cache = new HashMap<>();
        if (Files.exists(file)) {
            for (String line : Files.readAllLines(file, StandardCharsets.UTF_8)) {
                Prediction p = JSON.readValue(line, Prediction.class);
                cache.put(p.key(), p);
            }
        }
        return cache;
    }

    private static void sleep(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    /** Dự đoán đúng = cùng loại và chồng vị trí với một lần xuất hiện (nguyên từ) của đoạn sai kỳ vọng. */
    private static void score(Row row, List<Found> predicted, Map<IssueCategory, Tally> tallies) {
        for (Found p : predicted) {
            Tally t = tallies.get(p.category());
            if (t == null) {
                continue;
            }
            t.predicted++;
            if (row.expected().stream().anyMatch(e -> e.category() == p.category() && overlaps(row.sentence(), e, p))) {
                t.predictedCorrect++;
            }
        }
        for (Expected e : row.expected()) {
            Tally t = tallies.get(e.category());
            t.expected++;
            if (predicted.stream().anyMatch(p -> p.category() == e.category() && overlaps(row.sentence(), e, p))) {
                t.expectedFound++;
            }
        }
    }

    private static boolean overlaps(String text, Expected expected, Found predicted) {
        Matcher m = occurrences(text, expected.original());
        while (m.find()) {
            if (m.start() < predicted.end() && predicted.start() < m.end()) {
                return true;
            }
        }
        return false;
    }

    /** Các lần xuất hiện của đoạn sai, không phân biệt hoa thường; đầu/cuối là chữ thì phải là nguyên từ ("in" ≠ "playing"). */
    static Matcher occurrences(String text, String original) {
        String o = original.toLowerCase(Locale.ROOT);
        String letter = "[\\p{L}\\p{N}]";
        String regex = (Character.isLetterOrDigit(o.charAt(0)) ? "(?<!" + letter + ")" : "") + Pattern.quote(o)
                + (Character.isLetterOrDigit(o.charAt(o.length() - 1)) ? "(?!" + letter + ")" : "");
        return Pattern.compile(regex).matcher(text.toLowerCase(Locale.ROOT));
    }

    /** Cùng biến như WritingGradingService.promptVariables, với đề tự do. */
    private static Map<String, String> vars(String text, List<Sentence> sentences, String level) {
        var repeated = TextAnalysis.repeatedContentWords(text, 3);
        Map<String, String> vars = new HashMap<>();
        vars.put("level", level);
        vars.put("prompt_text", "(free writing, no prompt)");
        vars.put("scoring_note", "(none)");
        vars.put("min_words", "1");
        vars.put("max_words", "300");
        vars.put("word_count", String.valueOf(TextAnalysis.countWords(text)));
        vars.put("numbered_sentences", sentences.stream()
                .map(s -> "[" + s.index() + "] " + s.text())
                .collect(Collectors.joining("\n")));
        vars.put("repeated_words", repeated.isEmpty() ? "(none)" : repeated.stream()
                .map(r -> r.word() + " (" + r.count() + "x)")
                .collect(Collectors.joining(", ")));
        return vars;
    }

    /** Đọc prompt từ migration (dollar-quote $system$, $body$, $json$), để đánh giá đúng bản sẽ chạy. */
    static PromptTemplate promptFromMigration(int version) throws IOException {
        // Bỏ dòng ghi chú: ghi chú cũng nhắc tới $system$, $body$, $json$
        String sql = Files.readAllLines(MIGRATIONS.get(version), StandardCharsets.UTF_8).stream().filter(l -> !l.startsWith("--"))
                .collect(Collectors.joining("\n"));
        String system = between(sql, "$system$");
        String body = between(sql, "$body$");
        String schema = between(sql, "$json$");
        return new PromptTemplate("writing_grading", version, system, body, schema, 0.2);
    }

    private static String between(String sql, String tag) {
        int start = sql.indexOf(tag);
        int end = sql.indexOf(tag, start + tag.length());
        if (start < 0 || end < 0) {
            throw new IllegalStateException("Tag " + tag + " not found in the migration");
        }
        return sql.substring(start + tag.length(), end);
    }

    private static GeminiLlmAdapter adapter(String apiKey, PromptTemplate template) throws IOException {
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(HttpClient.newHttpClient());
        factory.setReadTimeout(Duration.ofSeconds(90));
        RestClient client = RestClient.builder().baseUrl(config("GEMINI_BASE_URL", BASE_URL)).requestFactory(factory)
                .defaultHeader("x-goog-api-key", apiKey).build();
        ObjectMapper json = new ObjectMapper();
        Map<String, String> raw = Map.of(
                "ai.model.text", json.valueToTree(config("GEMINI_TEXT_MODEL", "gemini-3.8-flash")).toString(),
                "ai.safety.block_threshold", "\"BLOCK_LOW_AND_ABOVE\"");
        SettingsPort settings = key -> Optional.ofNullable(raw.get(key));
        PromptTemplatePort prompts = name -> Optional.of(template);
        return new GeminiLlmAdapter(client, prompts, settings, Validation.buildDefaultValidatorFactory().getValidator(),
                json);
    }

    /** Ghép 7 câu dev thành một bài, để đo độ trễ gần với bài viết thật hơn là một câu. */
    private static List<Row> essays(List<Row> rows) {
        List<Row> essays = new ArrayList<>();
        for (int i = 0; i < 7; i++) {
            int offset = i;
            if (offset >= rows.size() / 7) {
                break;
            }
            // Lấy cách quãng để mỗi bài có đủ các loại lỗi
            List<Row> part = java.util.stream.IntStream.range(0, 7).mapToObj(k -> rows.get(offset + k * (rows.size() / 7))).toList();
            essays.add(new Row("e" + (i + 1), part.stream().map(Row::sentence).collect(Collectors.joining(" ")),
                    part.stream().flatMap(r -> r.expected().stream()).toList(), ""));
        }
        return essays;
    }

    static List<Row> readDataset(Path path) throws IOException {
        List<String> lines = Files.readAllLines(path, StandardCharsets.UTF_8);
        List<Row> rows = new ArrayList<>();
        for (int i = 1; i < lines.size(); i++) {
            if (lines.get(i).isBlank()) {
                continue;
            }
            List<String> cells = parseCsvLine(lines.get(i));
            if (cells.size() != 6) {
                throw new IllegalArgumentException("Line " + (i + 1) + ": expected 6 columns, got " + cells.size());
            }
            String reviewed = cells.get(4).trim().toLowerCase(Locale.ROOT);
            if (!List.of("", "0", "1", "x").contains(reviewed)) {
                throw new IllegalArgumentException("Line " + (i + 1) + ": reviewed must be empty, 1 or x");
            }
            List<Expected> expected = new ArrayList<>();
            String issues = cells.get(2).trim();
            for (String item : issues.isEmpty() ? new String[0] : issues.split("\\|")) {
                int colon = item.indexOf(':');
                IssueCategory category = colon < 0 ? null : IssueCategory.parse(item.substring(0, colon).trim());
                if (category == null || !REPORTED.contains(category)) {
                    throw new IllegalArgumentException("Line " + (i + 1) + ": bad expected issue '" + item + "'");
                }
                String original = item.substring(colon + 1);
                if (original.isBlank()) {
                    throw new IllegalArgumentException("Line " + (i + 1) + ": empty excerpt in '" + item + "'");
                }
                expected.add(new Expected(category, original));
            }
            rows.add(new Row(cells.get(0).trim(), cells.get(1), expected, reviewed));
        }
        return rows;
    }

    /** CSV một dòng: ô trong "..." được chứa dấu phẩy, "" là dấu nháy. */
    private static List<String> parseCsvLine(String line) {
        List<String> cells = new ArrayList<>();
        StringBuilder cell = new StringBuilder();
        boolean quoted = false;
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (quoted && c == '"' && i + 1 < line.length() && line.charAt(i + 1) == '"') {
                cell.append('"');
                i++;
            } else if (c == '"') {
                quoted = !quoted;
            } else if (c == ',' && !quoted) {
                cells.add(cell.toString());
                cell.setLength(0);
            } else {
                cell.append(c);
            }
        }
        cells.add(cell.toString());
        return cells;
    }

    private static String format(List<Expected> expected) {
        return expected.stream().map(e -> e.category().dbValue() + ":" + e.original()).collect(Collectors.joining("|"));
    }

    private static String csv(Object... cells) {
        List<String> out = new ArrayList<>();
        for (Object cell : cells) {
            out.add("\"" + String.valueOf(cell).replace("\"", "\"\"") + "\"");
        }
        return String.join(",", out);
    }

    private static String tallyRow(String name, Tally t) {
        return "%s,%d,%d,%d,%d,%s,%s".formatted(name, t.expected, t.predicted, t.expectedFound, t.predictedCorrect,
                num(t.precision()), num(t.recall()));
    }

    private static String num(double value) {
        return Double.isNaN(value) ? "" : String.format(Locale.ROOT, "%.3f", value);
    }

    private static String config(String name, String fallback) throws IOException {
        String value = System.getenv(name);
        if (value == null || value.isBlank()) {
            Path env = Path.of(".env");
            if (Files.exists(env)) {
                Properties properties = new Properties();
                try (InputStream in = Files.newInputStream(env)) {
                    properties.load(in);
                }
                value = properties.getProperty(name);
            }
        }
        return value == null || value.isBlank() ? fallback : value.trim();
    }
}
