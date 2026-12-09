package com.pela.challenge.domain;

/** Daily (5 sao, BR-16) hoặc Weekly vào Chủ nhật thay Daily (6 sao, BR-17). */
public enum ChallengeType {
    DAILY("daily", 5), WEEKLY("weekly", 6);

    private final String db;
    private final int maxStars;

    ChallengeType(String db, int maxStars) {
        this.db = db;
        this.maxStars = maxStars;
    }

    public String db() {
        return db;
    }

    public int maxStars() {
        return maxStars;
    }

    public static ChallengeType fromDb(String value) {
        return "weekly".equals(value) ? WEEKLY : DAILY;
    }
}
