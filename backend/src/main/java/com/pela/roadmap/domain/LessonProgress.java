package com.pela.roadmap.domain;

import java.util.UUID;

/** Dòng lesson_progress; {@code passed}/{@code total}: tiến độ phiên dở đọc từ resume_state (null nếu không có). */
public record LessonProgress(UUID lessonId, String status, Integer starsEarned, Integer passed, Integer total) {
}
