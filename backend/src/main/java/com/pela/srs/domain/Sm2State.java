package com.pela.srs.domain;

/** Trường SM-2 của một REVIEW_CARD (4.1.12). */
public record Sm2State(
        double easinessFactor,
        int repetitionCount,
        int intervalDays,
        int consecutiveIncorrectCount,
        boolean needsReinforcement,
        int errorCount) {
}
