package com.pela.gamification.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.gamification.domain.StarRatingPolicy.AccuracyBand;
import com.pela.gamification.domain.StarRatingPolicy.WritingBand;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Test vector chung với Vitest: {@code frontend/packages/fixtures/stars-cases.json} (BR-16, BR-17, BR-18, BR-36). */
class StarRatingPolicyTest {

    private static final Path FIXTURE = Path.of("..", "frontend", "packages", "fixtures", "stars-cases.json");

    private static JsonNode fixture() throws Exception {
        return new ObjectMapper().readTree(Files.readString(FIXTURE));
    }

    /** Fixture ghi ngưỡng % cho 1..5 sao; setting star.bands ghi {min_pct, stars}: bậc thứ i cho i+1 sao. */
    private static List<AccuracyBand> bands(JsonNode f) {
        List<AccuracyBand> out = new ArrayList<>();
        for (int i = 0; i < f.get("bands").size(); i++) {
            out.add(new AccuracyBand(f.get("bands").get(i).asDouble(), i + 1));
        }
        return out;
    }

    @Test
    void accuracyAndWeeklyCases() throws Exception {
        JsonNode f = fixture();
        List<AccuracyBand> bands = bands(f);
        for (JsonNode c : f.get("cases")) {
            int correct = c.get("correct").asInt();
            int total = c.get("total").asInt();
            int stars = "weekly_challenge".equals(c.get("kind").asText())
                    ? StarRatingPolicy.weekly(correct, total, bands, true)
                    : StarRatingPolicy.accuracy(correct, total, bands);
            assertThat(stars).as(c.get("id").asText()).isEqualTo(c.get("expected").asInt());
        }
    }

    @Test
    void weeklyBonusCanBeTurnedOff() throws Exception {
        assertThat(StarRatingPolicy.weekly(20, 20, bands(fixture()), false)).isEqualTo(5);
    }

    @Test
    void writingCases() throws Exception {
        JsonNode f = fixture();
        List<WritingBand> bands = new ArrayList<>();
        f.get("writingBands").forEach(b -> bands.add(new WritingBand(b.get("minScore").asInt(), b.get("stars").asInt())));
        for (JsonNode c : f.get("writingCases")) {
            assertThat(StarRatingPolicy.writing(c.get("score").asInt(), bands)).as(c.get("id").asText())
                    .isEqualTo(c.get("expected").asInt());
        }
    }

    @Test
    void replayAddsOnlyImprovement() throws Exception {
        for (JsonNode c : fixture().get("awardCases")) {
            Integer best = c.get("best").isNull() ? null : c.get("best").asInt();
            assertThat(StarRatingPolicy.replayIncrement(c.get("current").asInt(), best)).as(c.get("id").asText())
                    .isEqualTo(c.get("expected").asInt());
        }
    }
}
