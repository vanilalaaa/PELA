package com.pela.roadmap.application.port.in;

import com.pela.challenge.application.port.in.ChallengeStatusUseCase.TodayChallenge;
import com.pela.shared.domain.CefrLevel;
import java.util.UUID;

/** UC-06 Trang chủ (SRS 4.2.3): Star, streak, tiến độ, thẻ cần ôn, thông báo chưa đọc, bài học tiếp theo. */
public interface HomeSummaryUseCase {

    HomeSummary summary(UUID userId);

    /**
     * SRS 4.2.3: {@code vocabulary} = từ của cấp đang ở kho ôn ÷ từ trong Topic đã phát hành của cấp; {@code overall} = Topic
     * hoàn thành ÷ Topic của cấp, null khi cấp chưa có Topic.
     * {@code continueLesson} null khi không còn Lesson nào để học ở cấp hiện tại. {@code vocabulary}, {@code listening}, {@code writing} null
     * khi cấp hiện tại chưa có nội dung của kỹ năng đó.
     */
    record HomeSummary(CefrLevel cefrLevel, int starTotal, int currentStreak, long dueReviewCount,
            int unreadNotificationCount, Progress overall, Progress vocabulary, Progress listening,
            Progress writing, ContinueLesson continueLesson, TodayChallenge challenge) {
    }

    record Progress(int done, int total) {
    }

    record ContinueLesson(UUID topicId, String topicName, int topicOrder, UUID lessonId, int lessonOrder,
            int lessonCount) {
    }
}
