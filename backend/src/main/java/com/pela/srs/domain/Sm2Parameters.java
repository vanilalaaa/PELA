package com.pela.srs.domain;

/**
 * Tham số SM-2, đọc từ system_setting (MNT-3): srs.default_ef, srs.ef_floor, srs.quality_correct,
 * srs.quality_incorrect, srs.reinforce_after_incorrect, srs.first_intervals_days, srs.weak_graduation_ef,
 * srs.weak_error_count.
 */
public record Sm2Parameters(
        double defaultEf,
        double efFloor,
        int qualityCorrect,
        int qualityIncorrect,
        int reinforceAfterIncorrect,
        int firstIntervalDays,
        int secondIntervalDays,
        double weakGraduationEf,
        int weakErrorCount) {
}
