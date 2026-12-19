package com.pela.gamification.domain;

import java.util.List;

/**
 * Quy đổi kết quả phiên sang Star (BR-16, BR-17, BR-18) và luật làm lại (BR-36). Bậc sao đến từ system_setting
 * ({@code star.bands}, {@code star.writing_bands}); domain không biết giá trị mặc định nào (MNT-3).
 */
public final class StarRatingPolicy {

    public static final int MAX_STARS = 5;
    public static final int MAX_WEEKLY_STARS = 6;

    private StarRatingPolicy() {
    }

    /** Một bậc theo % đúng. */
    public record AccuracyBand(double minPct, int stars) {
    }

    /** Một bậc theo điểm Writing 0–100. */
    public record WritingBand(int minScore, int stars) {
    }

    /** BR-16: Lesson, Daily, Listening. */
    public static int accuracy(int correct, int total, List<AccuracyBand> bands) {
        if (total <= 0) {
            return 0; // phiên rỗng: 0 sao (stars-cases.json "empty-session")
        }
        // Không làm tròn: 79.9% không đạt bậc 80% (stars-cases.json)
        double pct = 100.0 * Math.min(Math.max(correct, 0), total) / total;
        int best = 0;
        double bestMin = Double.NEGATIVE_INFINITY;
        for (AccuracyBand b : bands) {
            if (pct >= b.minPct() && b.minPct() > bestMin) {
                best = b.stars();
                bestMin = b.minPct();
            }
        }
        return Math.min(MAX_STARS, best);
    }

    /** BR-17, AS-6: như BR-16, cộng 1 sao khi đúng 100% (nếu bật), tối đa 6. */
    public static int weekly(int correct, int total, List<AccuracyBand> bands, boolean bonusOnPerfect) {
        int base = accuracy(correct, total, bands);
        return Math.min(MAX_WEEKLY_STARS, base + (bonusOnPerfect && total > 0 && correct >= total ? 1 : 0));
    }

    /** BR-18: điểm Writing 0–100 → 0–5 sao. */
    public static int writing(int score, List<WritingBand> bands) {
        int best = 0;
        int bestMin = Integer.MIN_VALUE;
        for (WritingBand b : bands) {
            if (score >= b.minScore() && b.minScore() > bestMin) {
                best = b.stars();
                bestMin = b.minScore();
            }
        }
        return Math.min(MAX_STARS, best);
    }

    /** BR-36: chỉ cộng phần vượt kết quả tốt nhất trước đó; {@code previousBest} null = lần đầu. */
    public static int replayIncrement(int rating, Integer previousBest) {
        return Math.max(0, rating - Math.max(0, previousBest == null ? 0 : previousBest));
    }
}
