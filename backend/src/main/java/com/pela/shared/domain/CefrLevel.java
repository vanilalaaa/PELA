package com.pela.shared.domain;

import java.util.Optional;

/** Sáu cấp CEFR theo thứ tự tăng dần (A1 Newbie → C2 Master). */
public enum CefrLevel {
    A1, A2, B1, B2, C1, C2;

    public static Optional<CefrLevel> parse(String value) {
        if (value == null) {
            return Optional.empty();
        }
        try {
            return Optional.of(valueOf(value.trim()));
        } catch (IllegalArgumentException ex) {
            return Optional.empty();
        }
    }

    public static CefrLevel of(String value) {
        return parse(value).orElseThrow(() -> new IllegalArgumentException("Unknown CEFR level: " + value));
    }

    public boolean isAbove(CefrLevel other) {
        return compareTo(other) > 0;
    }

    public boolean isBelow(CefrLevel other) {
        return compareTo(other) < 0;
    }

    /** Cấp ngay dưới; empty nếu là A1. */
    public Optional<CefrLevel> previous() {
        return ordinal() == 0 ? Optional.empty() : Optional.of(values()[ordinal() - 1]);
    }
}
