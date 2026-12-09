package com.pela.challenge.application.port.in;

import java.time.LocalDate;
import java.util.UUID;

/** Trạng thái Challenge hôm nay cho Trang chủ và trung tâm luyện tập; không sinh phiên. */
public interface ChallengeStatusUseCase {

    TodayChallenge today(UUID userId);

    /**
     * {@code status}: not_started (chưa mở hôm nay), in_progress, completed. {@code questionCount}: số câu của phiên, hoặc
     * cỡ dự kiến theo thời gian học khi chưa sinh.
     */
    record TodayChallenge(LocalDate date, String type, UUID sessionId, String status, int questionCount,
            int answeredCount, Integer starsEarned, int maxStars, LocalDate nextWeeklyDate) {
    }
}
