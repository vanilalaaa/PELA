package com.pela.writing.application.port.in;

import java.util.UUID;

/** Tiến độ Viết ở Trang chủ (SRS 4.2.3). */
public interface WritingProgressUseCase {

    /** {@code done}: số đề của cấp có bài đã chấm; {@code total}: số đề đang dùng của cấp. */
    LevelProgress progress(UUID userId, String cefrLevel);

    record LevelProgress(int done, int total) {
    }
}
