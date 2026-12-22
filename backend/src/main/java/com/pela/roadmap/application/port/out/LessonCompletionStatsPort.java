package com.pela.roadmap.application.port.out;

import java.time.Instant;

public interface LessonCompletionStatsPort {

    /** Số cặp (learner, Lesson) có lần hoàn thành đầu tiên từ {@code since} trở đi. */
    long firstCompletionsSince(Instant since);
}
