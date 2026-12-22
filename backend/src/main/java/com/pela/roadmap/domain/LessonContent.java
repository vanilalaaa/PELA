package com.pela.roadmap.domain;

import com.pela.shared.domain.assessment.AssessmentQuestion;
import com.pela.shared.domain.generator.GeneratorConfig;
import com.pela.shared.domain.generator.Mulberry32;
import com.pela.shared.domain.generator.RuleBasedItemGenerator;
import com.pela.shared.domain.generator.TargetVocab;
import com.pela.shared.domain.generator.VocabEntry;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Lesson.Practice.Content: thẻ từ mới xen câu luyện (mỗi từ mới một câu), cứ hai từ mới thì xen một câu ôn từ Lesson
 * liền trước. Sinh theo luật với seed = id Lesson nên server dựng lại đúng bộ câu khi chấm (BR-23).
 */
public final class LessonContent {

    public static final String NEW_VOCAB = "new_vocab";
    public static final String REVIEW = "review";

    private LessonContent() {
    }

    /** {@code card} khác null với thẻ học; {@code question} khác null với câu hỏi, kèm {@code word} là từ đang hỏi. */
    public record Item(LessonWord card, AssessmentQuestion question, LessonWord word) {
    }

    public static int seedOf(UUID lessonId) {
        return Mulberry32.fnv1a32(lessonId.toString());
    }

    public static List<Item> build(UUID lessonId, List<LessonWord> words, List<LessonWord> previousLessonWords,
            int reviewCount, List<VocabEntry> topicPool) {
        int seed = seedOf(lessonId);
        List<LessonWord> newWords = words.stream().filter(LessonWord::isNewWord).toList();
        if (newWords.isEmpty()) {
            newWords = words;
        }
        List<LessonWord> review = Mulberry32.shuffle(new ArrayList<>(previousLessonWords), new Mulberry32(seed));
        review = review.subList(0, Math.min(Math.max(reviewCount, 0), review.size()));

        // Thứ tự câu hỏi: từ mới i, sau mỗi 2 từ mới chèn 1 câu ôn
        List<TargetVocab> targets = new ArrayList<>();
        List<LessonWord> sequence = new ArrayList<>();
        int r = 0;
        for (int i = 0; i < newWords.size(); i++) {
            targets.add(new TargetVocab(newWords.get(i).toEntry(), NEW_VOCAB));
            sequence.add(newWords.get(i));
            if (i % 2 == 1 && r < review.size()) {
                targets.add(new TargetVocab(review.get(r).toEntry(), REVIEW));
                sequence.add(null);
                r++;
            }
        }
        while (r < review.size()) {
            targets.add(new TargetVocab(review.get(r).toEntry(), REVIEW));
            sequence.add(null);
            r++;
        }
        Map<UUID, VocabEntry> byId = new HashMap<>();
        topicPool.forEach(v -> byId.put(v.vocabId(), v));
        targets.forEach(t -> byId.put(t.vocab().vocabId(), t.vocab()));
        List<VocabEntry> pool = new ArrayList<>(byId.values());
        var generated = RuleBasedItemGenerator.generateItems(seed, targets, pool, GeneratorConfig.defaults());

        Map<UUID, LessonWord> wordById = new HashMap<>();
        previousLessonWords.forEach(w -> wordById.put(w.vocabId(), w));
        words.forEach(w -> wordById.put(w.vocabId(), w));
        List<Item> items = new ArrayList<>();
        for (int i = 0; i < generated.size(); i++) {
            LessonWord cardWord = sequence.get(i);
            if (cardWord != null) {
                items.add(new Item(cardWord, null, null));
            }
            var g = generated.get(i);
            items.add(new Item(null, AssessmentQuestion.of(g, byId.get(g.vocabId())), wordById.get(g.vocabId())));
        }
        return items;
    }

    public static List<AssessmentQuestion> questions(List<Item> items) {
        return items.stream().filter(i -> i.question() != null).map(Item::question).toList();
    }
}
