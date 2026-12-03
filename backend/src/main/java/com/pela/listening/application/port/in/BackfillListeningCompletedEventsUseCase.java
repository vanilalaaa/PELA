package com.pela.listening.application.port.in;

/**
 * Gửi lại sự kiện hoàn thành cho mọi phiên nghe đã xong (tạo bù gamification). {@code starsAdded} tính lại theo thứ
 * tự completed_at (BR-36). Idempotent.
 */
public interface BackfillListeningCompletedEventsUseCase {

    /** @return số sự kiện đã gửi */
    int backfill();
}
