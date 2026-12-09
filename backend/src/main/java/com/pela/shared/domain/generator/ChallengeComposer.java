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
 *   <li>Weekly: thẻ đến hạn → thẻ khác trong review pool (xáo theo seed) → lặp lại từ đã chọn theo thứ tự, mỗi từ
 *       tối đa 2 lần; không bù từ mới.</li>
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
