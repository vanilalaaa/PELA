package com.pela.roadmap.application.port.in;

import java.util.List;
import java.util.UUID;

/**
 * BR-20, BR-36, ADR 0007: cộng Star vào bộ đếm mở khoá Final Test (topic_progress thuộc roadmap). Roadmap quyết định
 * Topic nào được cộng: Lesson chỉ cộng cho Topic chứa Lesson đó khi Topic đang khoá; nguồn khác cộng cho mọi Topic đang
 * khoá của learner. Gamification gọi trong cùng transaction ghi nhận phiên học.
 */
public interface AccumulateFinalTestUnlockStarsUseCase {

    enum UnlockStarSource { LESSON, DAILY, WEEKLY, LISTENING, WRITING }

    /**
     * @param stars    Daily/Weekly (kể cả sao thưởng)/Writing/Lesson: đủ số sao của phiên; Listening: phần tăng
     * @param lessonId bắt buộc khi source = LESSON; bỏ qua với nguồn khác
     * @return Topic vừa được mở thêm 1 lượt
     */
    List<UUID> accumulate(UUID userId, UnlockStarSource source, int stars, UUID lessonId);
}
