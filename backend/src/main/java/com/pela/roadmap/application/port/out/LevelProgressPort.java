package com.pela.roadmap.application.port.out;

import com.pela.shared.domain.CefrLevel;
import java.util.Map;
import java.util.UUID;

public interface LevelProgressPort {

    Map<CefrLevel, String> statuses(UUID userId);

    /** Ghi đè trạng thái các cấp trong map (upsert). */
    void save(UUID userId, Map<CefrLevel, String> statuses);
}
