package com.pela.gamification.domain;

import java.time.LocalDate;

/**
 * Trạng thái streak đã lưu (bảng streak). {@code lastActiveDate} là ngày cuối của chuỗi (ngày học hoặc ngày đã khôi
 * phục). {@code brokenStreak}/{@code brokenOn}: chuỗi vừa đứt vì lỡ đúng ngày {@code brokenOn} khi learner học lại
 * trước khi khôi phục (BR-27).
 */
public record StreakState(int current, int longest, LocalDate lastActiveDate, int restoresUsed,
        LocalDate restoresMonth, Integer brokenStreak, LocalDate brokenOn) {

    public static StreakState empty() {
        return new StreakState(0, 0, null, 0, null, null, null);
    }
}
