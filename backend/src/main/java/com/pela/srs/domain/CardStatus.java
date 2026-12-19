package com.pela.srs.domain;

/** Vòng đời thẻ (Appendix A.7). */
public enum CardStatus {
    NEW, LEARNING, REVIEW, LAPSED, MASTERED;

    public String dbValue() {
        return name().toLowerCase(java.util.Locale.ROOT);
    }

    public static CardStatus parse(String value) {
        return valueOf(value.toUpperCase(java.util.Locale.ROOT));
    }
}
