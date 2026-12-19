package com.pela.srs.application.port.in;

import java.util.Collection;
import java.util.Set;
import java.util.UUID;

/** Truy vấn review pool cho các module khác (Writing, BR-30). */
public interface ReviewQueueUseCase {

    /** Những từ (so khớp không phân biệt hoa thường) learner đã có thẻ trong review pool. Trả về dạng chữ thường. */
    Set<String> wordsInReviewPool(UUID userId, Collection<String> words);
}
