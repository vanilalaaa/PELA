package com.pela.srs.domain;

import java.time.LocalDate;

/**
 * SRS 3.7.2 SM2.Update, BR-4, BR-26, AS-10, AS-13. Phải cho kết quả giống hệt {@code sm2.ts} trên frontend:
 * test vector chung {@code frontend/packages/fixtures/sm2-cases.json}.
 */
public final class Sm2Calculator {

    /** Figure A-7: Review → Mastered khi repetition_count ≥ 5 và interval_days ≥ 21. */
    static final int MASTERED_REPETITIONS = 5;
    static final int MASTERED_INTERVAL_DAYS = 21;

    private Sm2Calculator() {
    }

    /** EF lưu numeric(4,2): làm tròn 2 chữ số half-up sau mỗi lần cập nhật (giống Math.round của JS). */
    public static double roundEf(double value) {
        return Math.round(value * 100) / 100.0;
    }

    public static Sm2State initial(Sm2Parameters p) {
        return new Sm2State(p.defaultEf(), 0, 0, 0, false, 0);
    }

    /** Áp một lần trả lời (đúng/sai) lên thẻ trong review pool (BR-3). */
    public static Sm2State apply(Sm2State s, boolean correct, Sm2Parameters p) {
        int q = correct ? p.qualityCorrect() : p.qualityIncorrect();   // AS-10
        int d = 5 - q;
        double ef = roundEf(s.easinessFactor() + (0.1 - d * (0.08 + d * 0.02)));
        if (ef < p.efFloor()) {
            ef = p.efFloor();                                           // BR-4
        }
        if (q < 3) {
            int failures = s.consecutiveIncorrectCount() + 1;
            boolean reinforce = failures >= p.reinforceAfterIncorrect(); // BR-26
            return new Sm2State(reinforce ? p.efFloor() : ef, 0, 1, failures,
                    s.needsReinforcement() || reinforce, s.errorCount() + 1);
        }
        int interval;
        if (s.repetitionCount() == 0) {
            interval = p.firstIntervalDays();
        } else if (s.repetitionCount() == 1) {
            interval = p.secondIntervalDays();
        } else {
            interval = (int) Math.round(s.intervalDays() * ef);
        }
        // BR-26 (d): một lần đúng xoá cờ và đặt lại consecutive_incorrect_count
        return new Sm2State(ef, s.repetitionCount() + 1, interval, 0, false, s.errorCount());
    }

    /** AS-13, BR-6, BR-20: EF khi tốt nghiệp Topic. */
    public static double graduationEf(int errorCount, Sm2Parameters p) {
        return errorCount >= p.weakErrorCount() ? p.weakGraduationEf() : p.defaultEf();
    }

    /**
     * BR-6 (thẻ trong pool): yếu khi lần ôn gần nhất sai (consecutive_incorrect_count > 0), hoặc chưa ôn lần nào
     * (last_reviewed_at null) và error_count ≥ srs.weak_error_count lúc tốt nghiệp. Nhãn yếu lúc tốt nghiệp hết sau lần
     * ôn đầu tiên (error_count chỉ tăng nên không dùng cho thẻ đã ôn). Câu SQL của DueList dùng đúng luật này.
     */
    public static boolean isWeak(Sm2State s, boolean reviewed, Sm2Parameters p) {
        return s.consecutiveIncorrectCount() > 0 || (!reviewed && s.errorCount() >= p.weakErrorCount());
    }

    /** next_review_date = ngày local của learner lúc trả lời + interval. */
    public static LocalDate nextReviewDate(LocalDate answeredLocalDate, int intervalDays) {
        return answeredLocalDate.plusDays(intervalDays);
    }

    /** Trạng thái mới sau một lần trả lời (Figure A-7). */
    public static CardStatus nextStatus(CardStatus previous, Sm2State after, boolean correct) {
        if (correct) {
            return after.repetitionCount() >= MASTERED_REPETITIONS && after.intervalDays() >= MASTERED_INTERVAL_DAYS
                    ? CardStatus.MASTERED : CardStatus.REVIEW;
        }
        return previous == CardStatus.REVIEW || previous == CardStatus.MASTERED ? CardStatus.LAPSED
                : previous == CardStatus.LAPSED ? CardStatus.LAPSED : CardStatus.LEARNING;
    }
}
