package com.pela.roadmap.application.port.in;

import java.util.List;
import java.util.UUID;

/**
 * BR-20, BR-36: cộng Star vào bộ đếm mở khoá Final Test của các Topic đang bị khoá (topic_progress thuộc roadmap).
 * Gamification gọi trong cùng transaction ghi nhận phiên học.
 */
public interface AccumulateFinalTestUnlockStarsUseCase {

    /**
     * @param stars    số sao tính cho bộ đếm (đã áp luật nguồn: Daily/Weekly/Writing đủ rating, Listening phần tăng,
     *                 Lesson đủ rating)
     * @param lessonId chỉ cho phiên Lesson: chỉ tính khi Lesson thuộc Topic đang khoá; null = mọi Topic đang khoá
     * @return Topic vừa được mở thêm 1 lượt
     */
    List<UUID> accumulate(UUID userId, int stars, UUID lessonId);
}
