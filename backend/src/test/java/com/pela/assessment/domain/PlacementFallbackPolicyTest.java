package com.pela.assessment.domain;

import com.pela.shared.domain.assessment.AssessmentGrade;
import static org.assertj.core.api.Assertions.assertThat;

import com.pela.assessment.domain.PlacementFallbackPolicy.Tier;
import com.pela.shared.domain.CefrLevel;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** Bảng UC-03 bước 4 (giá trị mặc định V16). */
class PlacementFallbackPolicyTest {

    static final Map<String, List<Tier>> TIERS = Map.of(
            "A2", List.of(new Tier(0, "A1")),
            "B1", List.of(new Tier(0, "A1")),
            "B2", List.of(new Tier(0, "A1"), new Tier(40, "A2")),
            "C1", List.of(new Tier(0, "A1"), new Tier(27, "A2"), new Tier(54, "B1")),
            "C2", List.of(new Tier(0, "A1"), new Tier(20, "A2"), new Tier(40, "B1"), new Tier(60, "B2")));

    static CefrLevel place(String oriented, int correct, int total) {
        var p = PlacementFallbackPolicy.place(CefrLevel.of(oriented), new AssessmentGrade(correct, total, Map.of()), 80, TIERS);
        return p.level();
    }

    @Test
    void passPlacesAtOrientedLevel() {
        var p = PlacementFallbackPolicy.place(CefrLevel.C1, new AssessmentGrade(12, 15, Map.of()), 80, TIERS);
        assertThat(p.passed()).isTrue();
        assertThat(p.level()).isEqualTo(CefrLevel.C1);
    }

    @Test
    void fallbackTiersUseLowerBoundsWithoutRounding() {
        assertThat(place("A2", 11, 15)).isEqualTo(CefrLevel.A1);
        assertThat(place("B1", 0, 15)).isEqualTo(CefrLevel.A1);
        assertThat(place("B2", 5, 13)).isEqualTo(CefrLevel.A1);   // 38.4%
        assertThat(place("B2", 6, 15)).isEqualTo(CefrLevel.A2);   // 40%
        assertThat(place("C1", 4, 15)).isEqualTo(CefrLevel.A1);   // 26.7%
        assertThat(place("C1", 8, 15)).isEqualTo(CefrLevel.A2);   // 53.3% - khoảng trống 53/54 thuộc bậc dưới
        assertThat(place("C1", 7, 13)).isEqualTo(CefrLevel.A2);   // 53.85% < 54
        assertThat(place("C1", 7, 12)).isEqualTo(CefrLevel.B1);   // 58.3%
    }

    @Test
    void c2Tiers() {
        assertThat(place("C2", 2, 15)).isEqualTo(CefrLevel.A1);
        assertThat(place("C2", 3, 15)).isEqualTo(CefrLevel.A2);
        assertThat(place("C2", 6, 15)).isEqualTo(CefrLevel.B1);
        assertThat(place("C2", 9, 15)).isEqualTo(CefrLevel.B2);
        assertThat(place("C2", 11, 15)).isEqualTo(CefrLevel.B2);  // 73.3%
    }

    @Test
    void missingOrInvalidTiersFallBackToA1() {
        assertThat(PlacementFallbackPolicy.place(CefrLevel.B2, new AssessmentGrade(10, 15, Map.of()), 80, Map.of())
                .level()).isEqualTo(CefrLevel.A1);
        var bad = Map.of("B1", List.of(new Tier(0, "C2")));
        assertThat(PlacementFallbackPolicy.place(CefrLevel.B1, new AssessmentGrade(1, 15, Map.of()), 80, bad).level())
                .isEqualTo(CefrLevel.A1);
    }
}
