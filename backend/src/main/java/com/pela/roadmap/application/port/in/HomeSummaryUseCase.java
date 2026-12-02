package com.pela.roadmap.application.port.in;

import com.pela.shared.domain.CefrLevel;
import java.util.UUID;

/** UC-06 Trang chủ (SRS 4.2.3): Star, streak, tiến độ, thẻ cần ôn, thông báo chưa đọc, bài học tiếp theo. */
public interface HomeSummaryUseCase {

    HomeSummary summary(UUID userId);

    /** {@code continueLesson} null khi không còn Lesson nào để học ở cấp hiện tại. */
    record HomeSummary(CefrLevel cefrLevel, int starTotal, int currentStreak, long dueReviewCount,
            int unreadNotificationCount, Progress vocabulary, ContinueLesson continueLesson) {
    }

    record Progress(int done, int total) {
    }

    record ContinueLesson(UUID topicId, String topicName, int topicOrder, UUID lessonId, int lessonOrder,
            int lessonCount) {
    }
}
