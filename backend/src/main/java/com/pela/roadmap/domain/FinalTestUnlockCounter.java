package com.pela.roadmap.domain;

/**
 * BR-20, AS-5: Topic bị khoá sau lượt Final Test thứ 3 trượt; mỗi khi stars_earned_since_lock đạt ngưỡng thì mở đúng
 * 1 lượt và đặt bộ đếm về 0 (phần dư không chuyển sang chu kỳ sau).
 */
public final class FinalTestUnlockCounter {

    private FinalTestUnlockCounter() {
    }

    public record Outcome(int counter, boolean attemptGranted) {
    }

    public static Outcome add(int counter, int stars, int threshold) {
        if (stars < 0 || threshold <= 0) {
            throw new IllegalArgumentException("stars must be >= 0 and threshold > 0");
        }
        int next = counter + stars;
        return next >= threshold ? new Outcome(0, true) : new Outcome(next, false);
    }
}
