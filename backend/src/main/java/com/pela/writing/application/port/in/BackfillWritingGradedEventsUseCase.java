package com.pela.writing.application.port.in;

/** Gửi lại sự kiện "đã chấm" cho mọi bài graded (tạo bù gamification cho dữ liệu cũ). Idempotent. */
public interface BackfillWritingGradedEventsUseCase {

    /** @return số sự kiện đã gửi */
    int backfill();
}
