package com.pela.srs.application.port.in;

import java.util.UUID;

/**
 * BR-9 (Writing.Grade.PushWeak): từ dùng sai trong Writing được thêm hoặc đẩy lên hàng ôn với
 * next_review_date = hôm nay theo múi giờ learner (origin = writing với thẻ mới). Idempotent; trả card_id.
 */
public interface PromoteMisusedWordsUseCase {

    UUID promote(UUID userId, UUID vocabId);
}
