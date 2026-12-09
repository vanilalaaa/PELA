package com.pela.identity.application.port.in;

import com.pela.shared.domain.CefrLevel;
import java.util.Optional;
import java.util.UUID;

/** Cấp CEFR hiện tại của learner (users.cefr_level). Rỗng = chưa xếp cấp (đang onboarding). */
public interface LearnerLevelUseCase {

    Optional<CefrLevel> currentLevel(UUID userId);

    void setLevel(UUID userId, CefrLevel level);
}
