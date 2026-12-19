package com.pela.srs.application.port.in;

import java.util.UUID;

/**
 * BR-20, BR-6, AS-13 (FinalTest.Take.Pass): đưa toàn bộ từ của Topic vào review pool. Từ có error_count ≥
 * srs.weak_error_count nhận EF srs.weak_graduation_ef, còn lại srs.default_ef. Gọi lại không tạo trùng và không
 * đặt lại thẻ đã ở pool.
 */
public interface GraduateTopicVocabularyUseCase {

    GraduationResult graduate(UUID userId, UUID topicId);

    /** added: thẻ mới vào pool; weak: trong đó số thẻ yếu; alreadyInPool: thẻ đã ở pool từ trước (không đổi). */
    record GraduationResult(int added, int weak, int alreadyInPool) {
    }
}
