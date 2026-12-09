package com.pela.shared.domain.generator;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Bộ sinh câu hỏi luyện từ theo luật (Challenge.Generate.Rules, UC-06, UC-07, UC-21, UC-22, UC-03, UC-25)
 * và bộ chấm đáp án tất định từ bản ghi {@code vocabulary} (BR-23).
 *
 * <p>Khớp tuyệt đối với {@code packages/domain/src/itemGenerator.ts} qua test vector
 * {@code frontend/packages/fixtures/item-generator-cases.json}.
 */
public final class RuleBasedItemGenerator {

    public static final int GENERATOR_VERSION = 1;

    private static final String ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    private static final int MIN_SPELLABLE_LEN = 2;
    private static final int MAX_SPELLABLE_LEN = 14;

    private enum FormatVariant {
        MCQ_WORD_TO_MEANING,
        MCQ_MEANING_TO_WORD,
        FILL_BLANK,
        SPELLING,
        LISTEN_CHOOSE
    }

    private RuleBasedItemGenerator() {
    }

    private static boolean isAsciiLetter(char ch) {
        return (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z');
    }

    /** Từ ghép chữ cái: chỉ gồm chữ cái ASCII A–Z, độ dài 2..14. */
    public static boolean isSpellableWord(String word) {
        if (word == null) {
            return false;
        }
        String w = word.trim();
        if (w.length() < MIN_SPELLABLE_LEN || w.length() > MAX_SPELLABLE_LEN) {
            return false;
        }
        for (int i = 0; i < w.length(); i++) {
            if (!isAsciiLetter(w.charAt(i))) {
                return false;
            }
        }
        return true;
    }

    /**
     * Thay lần xuất hiện nguyên từ đầu tiên của {@code word} trong {@code exampleSentence} bằng {@code ___}
     * (không phân biệt hoa thường, kiểm tra ranh giới chữ cái ASCII). Trả {@code null} nếu không tìm thấy.
     */
    public static String maskWordInSentence(String exampleSentence, String word) {
        if (exampleSentence == null || word == null) {
            return null;
        }
        String s = exampleSentence.trim();
        String w = word.trim();
        if (s.isEmpty() || w.isEmpty() || w.length() > s.length()) {
            return null;
        }

        String sLower = s.toLowerCase(Locale.ROOT);
        String wLower = w.toLowerCase(Locale.ROOT);
        int from = 0;
        while (from <= s.length() - w.length()) {
            int idx = sLower.indexOf(wLower, from);
            if (idx < 0) {
                return null;
            }
            boolean leftOk = idx == 0 || !isAsciiLetter(s.charAt(idx - 1));
            int rightIdx = idx + w.length();
            boolean rightOk = rightIdx == s.length() || !isAsciiLetter(s.charAt(rightIdx));
            if (leftOk && rightOk) {
                return s.substring(0, idx) + "___" + s.substring(rightIdx);
            }
            from = idx + 1;
        }
        return null;
    }

    public static List<GeneratedItem> generateItems(
            int seed,
            List<TargetVocab> targets,
            List<VocabEntry> distractorPool) {
        return generateItems(seed, targets, distractorPool, GeneratorConfig.defaults());
    }

    public static List<GeneratedItem> generateItems(
            int seed,
            List<TargetVocab> targets,
            List<VocabEntry> distractorPool,
            GeneratorConfig config) {
        Objects.requireNonNull(targets, "targets must not be null");
        Objects.requireNonNull(distractorPool, "distractorPool must not be null");
        GeneratorConfig cfg = config == null ? GeneratorConfig.defaults() : config;

        Mulberry32 rng = new Mulberry32(seed);
        Set<QuestionType> allowedTypes = cfg.allowedTypes().isEmpty()
                ? EnumSet.noneOf(QuestionType.class)
                : EnumSet.copyOf(cfg.allowedTypes());
        Set<McqDirection> allowedDirections = cfg.allowedMcqDirections().isEmpty()
                ? EnumSet.noneOf(McqDirection.class)
                : EnumSet.copyOf(cfg.allowedMcqDirections());

        List<VocabEntry> sortedPool = buildSortedUniquePool(targets, distractorPool);
        Map<UUID, Set<FormatVariant>> usedByVocab = new HashMap<>();
        List<GeneratedItem> result = new ArrayList<>(targets.size());

        for (int idx = 0; idx < targets.size(); idx++) {
            TargetVocab targetInput = targets.get(idx);
            VocabEntry vocab = targetInput.vocab();
            int position = idx + 1;
            UUID questionId = Mulberry32.deterministicQuestionId(seed, position);
            String source = targetInput.source();

            List<FormatVariant> eligible = eligibleVariantsFor(vocab, allowedTypes, allowedDirections);
            Set<FormatVariant> used = usedByVocab.get(vocab.vocabId());
            List<FormatVariant> unused = used == null
                    ? eligible
                    : eligible.stream().filter(v -> !used.contains(v)).toList();
            List<FormatVariant> candidates = unused.isEmpty() ? eligible : unused;
            FormatVariant variant = candidates.get(rng.nextInt(candidates.size()));

            usedByVocab.computeIfAbsent(vocab.vocabId(), k -> EnumSet.noneOf(FormatVariant.class)).add(variant);

            String trimmedWord = vocab.word().trim();
            String trimmedMeaning = vocab.meaning().trim();
            String trimmedAudio = hasNonBlank(vocab.audioUrl()) ? vocab.audioUrl().trim() : null;

            switch (variant) {
                case MCQ_WORD_TO_MEANING -> {
                    List<String> options = buildMcqOptions(
                            vocab, sortedPool, VocabEntry::meaning, cfg.optionCount(), rng);
                    result.add(new GeneratedItem(
                            position,
                            questionId,
                            vocab.vocabId(),
                            QuestionType.MCQ,
                            McqDirection.WORD_TO_MEANING,
                            source,
                            trimmedWord,
                            options,
                            trimmedAudio,
                            null,
                            null,
                            trimmedMeaning));
                }
                case MCQ_MEANING_TO_WORD -> {
                    List<String> options = buildMcqOptions(
                            vocab, sortedPool, VocabEntry::word, cfg.optionCount(), rng);
                    result.add(new GeneratedItem(
                            position,
                            questionId,
                            vocab.vocabId(),
                            QuestionType.MCQ,
                            McqDirection.MEANING_TO_WORD,
                            source,
                            trimmedMeaning,
                            options,
                            null,
                            null,
                            null,
                            trimmedWord));
                }
                case FILL_BLANK -> {
                    String masked = Objects.requireNonNull(
                            maskWordInSentence(vocab.exampleSentence(), vocab.word()));
                    List<String> options = buildMcqOptions(
                            vocab, sortedPool, VocabEntry::word, cfg.optionCount(), rng);
                    result.add(new GeneratedItem(
                            position,
                            questionId,
                            vocab.vocabId(),
                            QuestionType.FILL_BLANK,
                            null,
                            source,
                            masked,
                            options,
                            null,
                            trimmedMeaning,
                            null,
                            trimmedWord));
                }
                case SPELLING -> {
                    List<String> options = buildSpellingOptions(trimmedWord, cfg.spellingExtraLetters(), rng);
                    result.add(new GeneratedItem(
                            position,
                            questionId,
                            vocab.vocabId(),
                            QuestionType.SPELLING,
                            null,
                            source,
                            trimmedMeaning,
                            options,
                            trimmedAudio,
                            null,
                            trimmedWord.length(),
                            trimmedWord));
                }
                case LISTEN_CHOOSE -> {
                    List<String> options = buildMcqOptions(
                            vocab, sortedPool, VocabEntry::word, cfg.optionCount(), rng);
                    result.add(new GeneratedItem(
                            position,
                            questionId,
                            vocab.vocabId(),
                            QuestionType.LISTEN_CHOOSE,
                            null,
                            source,
                            "",
                            options,
                            trimmedAudio,
                            null,
                            null,
                            trimmedWord));
                }
            }
        }

        return List.copyOf(result);
    }

    /** Suy ra chiều câu MCQ khi payload cũ không ghi rõ {@code direction}. */
    public static McqDirection inferMcqDirection(
            McqDirection direction,
            List<String> options,
            VocabEntry vocab) {
        if (direction != null) {
            return direction;
        }
        List<String> opts = options == null ? List.of() : options;
        boolean hasMeaning = opts.contains(vocab.meaning().trim());
        boolean hasWord = opts.contains(vocab.word().trim());
        if (hasWord && !hasMeaning) {
            return McqDirection.MEANING_TO_WORD;
        }
        return McqDirection.WORD_TO_MEANING;
    }

    /** Đáp án chuẩn suy trực tiếp từ bản ghi {@code vocabulary} (BR-23). */
    public static String expectedAnswerForVocab(GradableQuestionSpec spec, VocabEntry vocab) {
        Objects.requireNonNull(spec, "spec must not be null");
        Objects.requireNonNull(vocab, "vocab must not be null");
        if (spec.type() == QuestionType.MCQ) {
            McqDirection dir = inferMcqDirection(spec.direction(), spec.options(), vocab);
            return dir == McqDirection.MEANING_TO_WORD ? vocab.word().trim() : vocab.meaning().trim();
        }
        return vocab.word().trim();
    }

    /**
     * Chấm đáp án thô dựa trên bản ghi {@code vocabulary} (BR-23):
     * <ul>
     *   <li>{@code fill_blank}, {@code spelling}: bỏ khoảng trắng hai đầu, không phân biệt hoa thường.</li>
     *   <li>{@code mcq}, {@code listen_choose}: khớp nguyên văn phương án chuẩn của từ vựng.</li>
     * </ul>
     */
    public static boolean gradeItemAnswer(GradableQuestionSpec spec, VocabEntry vocab, String userAnswer) {
        Objects.requireNonNull(spec, "spec must not be null");
        Objects.requireNonNull(vocab, "vocab must not be null");
        if (userAnswer == null) {
            return false;
        }
        if (spec.type() == QuestionType.FILL_BLANK || spec.type() == QuestionType.SPELLING) {
            String expected = vocab.word().trim().toLowerCase(Locale.ROOT);
            return !expected.isEmpty() && userAnswer.trim().toLowerCase(Locale.ROOT).equals(expected);
        }
        return userAnswer.equals(expectedAnswerForVocab(spec, vocab));
    }

    /**
     * Kiểm tra payload câu hỏi do client gửi (khi offline) có nhất quán với bản ghi {@code vocabulary} trên server
     * hay không: phương án đúng phải thực sự nằm trong các phương án đã phát (BR-23).
     */
    public static boolean isPayloadConsistentWithVocab(GradableQuestionSpec spec, VocabEntry vocab) {
        Objects.requireNonNull(spec, "spec must not be null");
        Objects.requireNonNull(vocab, "vocab must not be null");

        List<String> options = spec.options();
        String word = vocab.word().trim();
        String meaning = vocab.meaning().trim();
        if (word.isEmpty() || meaning.isEmpty()) {
            return false;
        }

        return switch (spec.type()) {
            case MCQ -> {
                if (!hasDistinctNonEmptyOptions(options)) {
                    yield false;
                }
                if (spec.direction() == McqDirection.WORD_TO_MEANING) {
                    yield options.contains(meaning);
                }
                if (spec.direction() == McqDirection.MEANING_TO_WORD) {
                    yield options.contains(word);
                }
                yield options.contains(meaning) || options.contains(word);
            }
            case LISTEN_CHOOSE -> hasDistinctNonEmptyOptions(options) && options.contains(word);
            case FILL_BLANK -> {
                if (options.isEmpty()) {
                    yield true;
                }
                String wordLower = word.toLowerCase(Locale.ROOT);
                yield hasDistinctNonEmptyOptions(options)
                        && options.stream().anyMatch(o -> o != null && o.trim().toLowerCase(Locale.ROOT).equals(wordLower));
            }
            case SPELLING -> {
                Map<Character, Integer> needed = new HashMap<>();
                String upperWord = word.toUpperCase(Locale.ROOT);
                for (int i = 0; i < upperWord.length(); i++) {
                    needed.merge(upperWord.charAt(i), 1, Integer::sum);
                }
                Map<Character, Integer> available = new HashMap<>();
                for (String opt : options) {
                    if (opt == null) {
                        yield false;
                    }
                    String tile = opt.trim().toUpperCase(Locale.ROOT);
                    if (tile.length() != 1) {
                        yield false;
                    }
                    available.merge(tile.charAt(0), 1, Integer::sum);
                }
                for (Map.Entry<Character, Integer> entry : needed.entrySet()) {
                    if (available.getOrDefault(entry.getKey(), 0) < entry.getValue()) {
                        yield false;
                    }
                }
                yield true;
            }
        };
    }

    private static boolean hasDistinctNonEmptyOptions(List<String> options) {
        if (options.isEmpty()) {
            return false;
        }
        Set<String> seen = new HashSet<>();
        for (String opt : options) {
            if (opt == null) {
                return false;
            }
            String trimmed = opt.trim();
            if (trimmed.isEmpty()) {
                return false;
            }
            if (!seen.add(trimmed.toLowerCase(Locale.ROOT))) {
                return false;
            }
        }
        return true;
    }

    private static boolean hasNonBlank(String value) {
        return value != null && !value.trim().isEmpty();
    }

    private static boolean nonBlankEqualIgnoreCase(String a, String b) {
        if (!hasNonBlank(a) || !hasNonBlank(b)) {
            return false;
        }
        return a.trim().toLowerCase(Locale.ROOT).equals(b.trim().toLowerCase(Locale.ROOT));
    }

    /**
     * Sắp xếp ổn định theo chuỗi {@code vocabId.toString()} (UTF-16 code units), không dùng {@code UUID.compareTo}
     * vì {@code UUID.compareTo} so số nguyên có dấu 64-bit làm lệch thứ tự {@code '8'..'f'} so với TypeScript.
     */
    private static List<VocabEntry> buildSortedUniquePool(
            List<TargetVocab> targets,
            List<VocabEntry> distractorPool) {
        List<VocabEntry> combined = new ArrayList<>(targets.size() + distractorPool.size());
        for (TargetVocab t : targets) {
            combined.add(t.vocab());
        }
        combined.addAll(distractorPool);
        combined.sort(Comparator.comparing(v -> v.vocabId().toString()));

        List<VocabEntry> unique = new ArrayList<>(combined.size());
        UUID lastId = null;
        for (VocabEntry entry : combined) {
            if (!entry.vocabId().equals(lastId)) {
                unique.add(entry);
                lastId = entry.vocabId();
            }
        }
        return unique;
    }

    @FunctionalInterface
    private interface VocabValueExtractor {
        String extract(VocabEntry entry);
    }

    private static List<String> buildMcqOptions(
            VocabEntry target,
            List<VocabEntry> sortedPool,
            VocabValueExtractor extractor,
            int optionCount,
            Mulberry32 rng) {
        String correct = extractor.extract(target).trim();
        int needed = Math.max(0, optionCount - 1);
        Set<String> seenKeys = new HashSet<>();
        seenKeys.add(correct.toLowerCase(Locale.ROOT));

        String targetWordKey = target.word().trim().toLowerCase(Locale.ROOT);
        String targetMeaningKey = target.meaning().trim().toLowerCase(Locale.ROOT);

        List<List<VocabEntry>> tiers = List.of(
                new ArrayList<>(),
                new ArrayList<>(),
                new ArrayList<>(),
                new ArrayList<>());

        for (VocabEntry candidate : sortedPool) {
            if (candidate.vocabId().equals(target.vocabId())) {
                continue;
            }
            if (candidate.word().trim().toLowerCase(Locale.ROOT).equals(targetWordKey)
                    || candidate.meaning().trim().toLowerCase(Locale.ROOT).equals(targetMeaningKey)) {
                continue;
            }
            String val = extractor.extract(candidate).trim();
            if (val.isEmpty() || val.toLowerCase(Locale.ROOT).equals(correct.toLowerCase(Locale.ROOT))) {
                continue;
            }
            boolean sameTopic = nonBlankEqualIgnoreCase(candidate.topic(), target.topic());
            boolean sameLevel = nonBlankEqualIgnoreCase(candidate.cefrLevel(), target.cefrLevel());
            int tierIndex = (sameTopic && sameLevel) ? 0 : sameLevel ? 1 : sameTopic ? 2 : 3;
            tiers.get(tierIndex).add(candidate);
        }

        List<String> picked = new ArrayList<>(needed);
        for (List<VocabEntry> tier : tiers) {
            if (picked.size() >= needed) {
                break;
            }
            if (tier.isEmpty()) {
                continue;
            }
            List<VocabEntry> shuffled = Mulberry32.shuffle(tier, rng);
            for (VocabEntry candidate : shuffled) {
                String val = extractor.extract(candidate).trim();
                String key = val.toLowerCase(Locale.ROOT);
                if (seenKeys.add(key)) {
                    picked.add(val);
                    if (picked.size() >= needed) {
                        break;
                    }
                }
            }
        }

        List<String> all = new ArrayList<>(1 + picked.size());
        all.add(correct);
        all.addAll(picked);
        return Mulberry32.shuffle(all, rng);
    }

    private static List<String> buildSpellingOptions(String word, int extraCount, Mulberry32 rng) {
        String upper = word.trim().toUpperCase(Locale.ROOT);
        List<String> wordLetters = new ArrayList<>(upper.length());
        Set<Character> present = new HashSet<>();
        for (int i = 0; i < upper.length(); i++) {
            char ch = upper.charAt(i);
            wordLetters.add(String.valueOf(ch));
            present.add(ch);
        }

        List<String> candidates = new ArrayList<>(ALPHABET.length());
        for (int i = 0; i < ALPHABET.length(); i++) {
            char ch = ALPHABET.charAt(i);
            if (!present.contains(ch)) {
                candidates.add(String.valueOf(ch));
            }
        }

        List<String> extras = (extraCount > 0 && !candidates.isEmpty())
                ? Mulberry32.shuffle(candidates, rng).subList(0, Math.min(extraCount, candidates.size()))
                : List.of();

        List<String> all = new ArrayList<>(wordLetters.size() + extras.size());
        all.addAll(wordLetters);
        all.addAll(extras);
        return Mulberry32.shuffle(all, rng);
    }

    private static List<FormatVariant> eligibleVariantsFor(
            VocabEntry vocab,
            Set<QuestionType> allowedTypes,
            Set<McqDirection> allowedDirections) {
        List<FormatVariant> variants = new ArrayList<>(5);
        if (allowedTypes.contains(QuestionType.MCQ)) {
            if (allowedDirections.contains(McqDirection.WORD_TO_MEANING)) {
                variants.add(FormatVariant.MCQ_WORD_TO_MEANING);
            }
            if (allowedDirections.contains(McqDirection.MEANING_TO_WORD)) {
                variants.add(FormatVariant.MCQ_MEANING_TO_WORD);
            }
        }
        if (allowedTypes.contains(QuestionType.FILL_BLANK)
                && maskWordInSentence(vocab.exampleSentence(), vocab.word()) != null) {
            variants.add(FormatVariant.FILL_BLANK);
        }
        if (allowedTypes.contains(QuestionType.SPELLING) && isSpellableWord(vocab.word())) {
            variants.add(FormatVariant.SPELLING);
        }
        if (allowedTypes.contains(QuestionType.LISTEN_CHOOSE) && hasNonBlank(vocab.audioUrl())) {
            variants.add(FormatVariant.LISTEN_CHOOSE);
        }
        if (variants.isEmpty()) {
            variants.add(allowedDirections.contains(McqDirection.MEANING_TO_WORD)
                            && !allowedDirections.contains(McqDirection.WORD_TO_MEANING)
                    ? FormatVariant.MCQ_MEANING_TO_WORD
                    : FormatVariant.MCQ_WORD_TO_MEANING);
        }
        return variants;
    }
}
