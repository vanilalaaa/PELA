package com.pela.gamification.domain;

import java.util.Locale;

/** Loại phiên học được tính Star/streak (BR-10, BR-11). */
public enum SessionSource {
    LESSON(5, true),
    DAILY(5, false),
    WEEKLY(6, false),
    LISTENING(5, true),
    WRITING(5, false);

    private final int maxStars;
    private final boolean replayable;

    SessionSource(int maxStars, boolean replayable) {
        this.maxStars = maxStars;
        this.replayable = replayable;
    }

    public int maxStars() {
        return maxStars;
    }

    /** BR-36: Lesson và bài nghe làm lại được; chỉ cộng phần tăng. */
    public boolean replayable() {
        return replayable;
    }

    public String code() {
        return name().toLowerCase(Locale.ROOT);
    }
}
