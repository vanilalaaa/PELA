package com.pela.listening.application.port.in;

import java.util.UUID;

/** Tiến độ Nghe ở Trang chủ (SRS 4.2.3). */
public interface ListeningProgressUseCase {

    /** {@code done}: số bài nghe khác nhau đã hoàn thành; {@code total}: số bài nghe đang mở của cấp. */
    LevelProgress progress(UUID userId, String cefrLevel);

    record LevelProgress(int done, int total) {
    }
}
