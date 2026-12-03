package com.pela.gamification.domain;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

/** Một dòng xếp hạng; {@link #rank} xếp hạng kiểu thi đấu (bằng sao thì cùng hạng, hạng sau nhảy cóc). */
public record RankedEntry(UUID userId, int starTotal, int rank) {

    /** Xếp hạng lại một tập con (scope Friends) theo star_total giảm dần, hoà thì theo userId cho ổn định. */
    public static List<RankedEntry> rank(List<RankedEntry> entries) {
        List<RankedEntry> sorted = new ArrayList<>(entries);
        sorted.sort(Comparator.comparingInt(RankedEntry::starTotal).reversed().thenComparing(RankedEntry::userId));
        List<RankedEntry> out = new ArrayList<>();
        for (int i = 0; i < sorted.size(); i++) {
            RankedEntry e = sorted.get(i);
            int rank = i > 0 && sorted.get(i - 1).starTotal() == e.starTotal() ? out.get(i - 1).rank() : i + 1;
            out.add(new RankedEntry(e.userId(), e.starTotal(), rank));
        }
        return out;
    }
}
