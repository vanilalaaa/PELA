package com.pela.writing.application.port.in;

import java.util.List;
import java.util.UUID;

/** Chủ đề để chọn đề Writing (Writing.Prompt.Select, API-55). */
public interface WritingTopicsUseCase {

    /** Chủ đề có ít nhất một đề đang dùng ở trình độ hiện tại; chủ đề hợp sở thích của learner đứng trước. */
    List<TopicItem> topics(UUID userId);

    /**
     * @param doneCount số đề learner đã có bài được chấm
     * @param preferred khớp một sở thích trong khảo sát
     */
    record TopicItem(String topic, int promptCount, int doneCount, boolean preferred) {
    }
}
