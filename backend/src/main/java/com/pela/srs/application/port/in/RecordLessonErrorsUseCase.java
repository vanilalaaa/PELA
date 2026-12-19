package com.pela.srs.application.port.in;

import java.util.Collection;
import java.util.UUID;

/**
 * BR-21: sai liên tiếp tối đa số lần cho phép trong Lesson thì tăng error_count của từ cho learner. Thẻ chưa có được
 * tạo ngoài review pool (in_pool = false); error_count dùng khi tốt nghiệp Topic (BR-6, BR-20).
 */
public interface RecordLessonErrorsUseCase {

    void incrementErrorCounts(UUID userId, Collection<UUID> vocabIds);
}
