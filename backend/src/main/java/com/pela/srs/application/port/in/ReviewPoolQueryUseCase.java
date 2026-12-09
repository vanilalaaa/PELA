package com.pela.srs.application.port.in;

import java.util.List;
import java.util.UUID;

/** vocab_id của mọi thẻ trong review pool của learner (Weekly bù thẻ, Daily loại từ đã ở pool khỏi từ mới). */
public interface ReviewPoolQueryUseCase {

    List<UUID> poolVocabIds(UUID userId);
}
