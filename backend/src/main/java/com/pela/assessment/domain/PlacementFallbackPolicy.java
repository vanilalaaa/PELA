package com.pela.assessment.domain;

import com.pela.shared.domain.assessment.AssessmentGrade;
import com.pela.shared.domain.CefrLevel;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

/**
 * BR-19 (UC-03 bước 3–4): đạt ({@code passPercent}) thì xếp đúng cấp định hướng; trượt thì xếp theo bảng bậc của cấp
 * định hướng — chọn bậc có {@code minPercent} lớn nhất không vượt tỉ lệ đúng (so theo cận dưới, không làm tròn).
 */
public final class PlacementFallbackPolicy {

    private PlacementFallbackPolicy() {
    }

    public record Tier(double minPercent, String level) {
    }

    public record Placement(boolean passed, CefrLevel level) {
    }

    public static Placement place(CefrLevel oriented, AssessmentGrade grade, double passPercent,
            Map<String, List<Tier>> tiers) {
        if (grade.reaches(passPercent)) {
            return new Placement(true, oriented);
        }
        CefrLevel fallback = tiers.getOrDefault(oriented.name(), List.of()).stream()
                .filter(t -> grade.reaches(t.minPercent()))
                .max(Comparator.comparingDouble(Tier::minPercent))
                .flatMap(t -> CefrLevel.parse(t.level()))
                .filter(l -> l.isBelow(oriented))
                .orElse(CefrLevel.A1);
        return new Placement(false, fallback);
    }
}
