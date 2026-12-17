package com.pela.shared.domain.generator;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Chọn từ cho Daily / Weekly Challenge theo luật (UC-21, UC-22, Challenge.Generate.DueList/Size, BR-6, BR-9, BR-26).
 * Bản Java của {@code composeChallenge} trong {@code @pela/domain}; test vector dùng chung
 * {@code frontend/packages/fixtures/challenge-compose-cases.json}.
 *
 * <ul>
 *   <li>Daily: thẻ đến hạn theo thứ tự SM2.DueList; thiếu thì bù từ mới (UC-21 E1) xáo theo seed.</li>
 *   <li>Weekly: thẻ đến hạn → thẻ khác trong review pool (xáo theo seed) → từ đã học trong Lesson chưa vào pool
 *       (K9, xáo theo seed, nguồn new_vocab) → lặp lại từ đã chọn theo thứ tự, mỗi từ tối đa 2 lần; không bù từ mới
 *       chưa học. Ít từ khác nhau hơn {@code challenge.weekly.min_words} thì người gọi phát Daily (K9).</li>
 * </ul>
 */
public final class ChallengeComposer {

    public static final String DUE_REVIEW = "due_review";
    public static final String WEAK = "weak";
    public static final String NEW_VOCAB = "new_vocab";

    private ChallengeComposer() {
    }

    public enum Mode { DAILY, WEEKLY }

    /** @param weak BR-6 yếu hoặc BR-26 cần củng cố */
    public record DueVocab(UUID vocabId, boolean weak) {
    }

    public record Target(UUID vocabId, String source) {
    }

    public static List<Target> compose(int seed, int size, Mode mode, List<DueVocab> due, List<UUID> otherPool,
            List<UUID> newVocab) {
        return compose(seed, size, mode, due, otherPool, newVocab, List.of());
    }

    /** K9: số từ khác nhau trong bộ đã chọn. */
    public static int distinctVocabCount(List<Target> targets) {
        return (int) targets.stream().map(Target::vocabId).distinct().count();
    }

    /** @param learnedVocab Weekly (K9): từ đã học trong Lesson nhưng chưa vào review pool */
    public static List<Target> compose(int seed, int size, Mode mode, List<DueVocab> due, List<UUID> otherPool,
            List<UUID> newVocab, List<UUID> learnedVocab) {
        int n = Math.max(0, size);
        Mulberry32 rng = new Mulberry32(seed);
        List<Target> out = new ArrayList<>();
        Set<UUID> chosen = new HashSet<>();
        for (DueVocab d : due) {
            if (out.size() >= n) {
                break;
            }
            if (chosen.add(d.vocabId())) {
                out.add(new Target(d.vocabId(), d.weak() ? WEAK : DUE_REVIEW));
            }
        }
        if (mode == Mode.DAILY) {
            for (UUID v : Mulberry32.shuffle(newVocab.stream().filter(v -> !chosen.contains(v)).toList(), rng)) {
                if (out.size() >= n) {
                    break;
                }
                if (chosen.add(v)) {
                    out.add(new Target(v, NEW_VOCAB));
                }
            }
            return out;
        }
        for (UUID v : Mulberry32.shuffle(otherPool.stream().filter(v -> !chosen.contains(v)).toList(), rng)) {
            if (out.size() >= n) {
                break;
            }
            if (chosen.add(v)) {
                out.add(new Target(v, DUE_REVIEW));
            }
        }
        for (UUID v : Mulberry32.shuffle(learnedVocab.stream().filter(v -> !chosen.contains(v)).toList(), rng)) {
            if (out.size() >= n) {
                break;
            }
            if (chosen.add(v)) {
                out.add(new Target(v, NEW_VOCAB));
            }
        }
        List<Target> firstPass = List.copyOf(out);
        for (Target t : firstPass) {
            if (out.size() >= n) {
                break;
            }
            out.add(t);
        }
        return out;
    }
}
