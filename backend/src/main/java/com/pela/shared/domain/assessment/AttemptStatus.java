package com.pela.shared.domain.assessment;

/** Trạng thái lượt làm bài online (V13). */
public enum AttemptStatus {
    IN_PROGRESS("in_progress"), SUBMITTED("submitted"), EXPIRED("expired");

    private final String db;

    AttemptStatus(String db) {
        this.db = db;
    }

    public String db() {
        return db;
    }

    public static AttemptStatus fromDb(String value) {
        for (AttemptStatus s : values()) {
            if (s.db.equals(value)) {
                return s;
            }
        }
        throw new IllegalArgumentException("Unknown attempt status " + value);
    }
}
