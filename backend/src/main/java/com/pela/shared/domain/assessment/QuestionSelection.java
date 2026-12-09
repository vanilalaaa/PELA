package com.pela.shared.domain.assessment;

import com.pela.shared.domain.generator.GeneratorConfig;
import com.pela.shared.domain.generator.Mulberry32;
import com.pela.shared.domain.generator.RuleBasedItemGenerator;
import com.pela.shared.domain.generator.TargetVocab;
import com.pela.shared.domain.generator.VocabEntry;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Chọn ngẫu nhiên theo seed {@code count} từ trong kho của cấp và sinh câu theo luật (AS-12, không gọi AI). */
public final class QuestionSelection {

    private QuestionSelection() {
    }

    /** Placement và Level-Up: chọn nghĩa và điền từ (AS-12). */
    public static List<AssessmentQuestion> generate(int seed, List<VocabEntry> pool, int count) {
        return generate(seed, pool, count, GeneratorConfig.placementAndLevelUp());
    }

    /** Final Test dùng các dạng câu của Daily Challenge (FinalTest.Take.Composition). */
    public static List<AssessmentQuestion> generate(int seed, List<VocabEntry> pool, int count, GeneratorConfig config) {
        List<VocabEntry> shuffled = Mulberry32.shuffle(new ArrayList<>(pool), new Mulberry32(seed));
        List<TargetVocab> targets = shuffled.subList(0, Math.min(count, shuffled.size())).stream()
                .map(TargetVocab::new).toList();
        Map<UUID, VocabEntry> byId = pool.stream().collect(Collectors.toMap(VocabEntry::vocabId, Function.identity(),
                (a, b) -> a));
        return RuleBasedItemGenerator.generateItems(seed, targets, pool, config)
                .stream().map(item -> AssessmentQuestion.of(item, byId.get(item.vocabId()))).toList();
    }

    /** Seed 32 bit lấy từ id của attempt (id do server sinh). */
    public static int seedOf(UUID attemptId) {
        return Mulberry32.fnv1a32(attemptId.toString());
    }
}
