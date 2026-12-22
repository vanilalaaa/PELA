package com.pela.writing.application.port.out;

import java.util.List;
import java.util.UUID;

/** Thống kê đề Writing đang dùng của kho theo chủ đề, kèm số đề learner đã có bài được chấm. */
public interface PromptCatalogPort {

    List<TopicCount> topics(UUID userId, String cefrLevel);

    record TopicCount(String topic, int promptCount, int gradedCount) {
    }
}
