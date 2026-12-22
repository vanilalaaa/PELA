package com.pela.admin.application.port.in;

import java.util.List;

/** API-30: danh sách chọn và giới hạn cho màn nhập / sửa bài nghe và đề Writing; mọi giá trị từ system_setting. */
public interface ListeningOptionsUseCase {

    /** @param topics topic có trong kho đề Writing; Listening dùng chung danh sách này */
    record Options(List<String> voices, List<String> topics, Limits limits) {
    }

    /** @param maxFileBytes dung lượng tối đa của tệp đề Writing; {@code maxCsvBytes}: file CSV Listening */
    record Limits(int maxSpeakers, int maxTranscriptChars, long maxCsvBytes, long maxFileBytes) {
    }

    Options options();
}
