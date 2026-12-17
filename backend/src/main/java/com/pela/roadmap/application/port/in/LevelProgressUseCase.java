package com.pela.roadmap.application.port.in;

import com.pela.shared.domain.CefrLevel;
import java.util.Map;
import java.util.UUID;

/** level_progress: trạng thái từng cấp CEFR của learner (locked / unlocked / completed). */
public interface LevelProgressUseCase {

    /**
     * Xếp learner vào {@code level} (Placement BR-19, Level-Up BR-28): mọi cấp thấp hơn thành completed, {@code level}
     * thành unlocked (giữ completed nếu đã hoàn thành), cấp cao hơn chưa hoàn thành thì locked. Không thêm từ vựng vào
     * review pool.
     */
    void placeAt(UUID userId, CefrLevel level);

    /** UC-25 xuống cấp: mở {@code level} nếu đang locked; trạng thái các cấp khác giữ nguyên. */
    void moveDownTo(UUID userId, CefrLevel level);

    /** K6: cấp cao nhất (C2) hoàn thành: chỉ đánh dấu completed, không mở cấp nào. */
    void complete(UUID userId, CefrLevel level);

    Map<CefrLevel, String> statuses(UUID userId);
}
