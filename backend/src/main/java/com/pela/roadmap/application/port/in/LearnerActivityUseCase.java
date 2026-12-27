package com.pela.roadmap.application.port.in;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Admin.Accounts.Detail (UC-16, API-76): tên Lesson/Topic và lượt Final Test cho phần hoạt động học của learner. */
public interface LearnerActivityUseCase {

    /** Phiên Lesson → Topic và thứ tự Lesson; phiên không còn thì không có khoá. */
    Map<UUID, LessonRef> lessons(Collection<UUID> sessionIds);

    /** Các lượt Final Test đã kết thúc của learner, mới nhất trước. */
    List<FinalTestResult> recentFinalTests(UUID userId, int limit);

    record LessonRef(String topicName, int lessonOrder) {
    }

    record FinalTestResult(UUID attemptId, String topicName, boolean passed, Instant submittedAt) {
    }
}
