package com.pela.roadmap.application.port.in;

import java.time.Instant;

/** Admin Dashboard (UC-20, API-71): số Lesson hoàn thành theo thời gian. */
public interface LessonCompletionStatsUseCase {

    /** Số cặp (learner, Lesson) hoàn thành LẦN ĐẦU từ {@code since} trở đi; làm lại Lesson không tính. */
    long firstCompletionsSince(Instant since);
}
