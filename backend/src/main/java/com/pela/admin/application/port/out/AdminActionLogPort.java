package com.pela.admin.application.port.out;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Đọc admin_action_log (BR-35); bảng chỉ thêm, không sửa/xoá. */
public interface AdminActionLogPort {

    List<Entry> page(Filter filter, int offset, int limit);

    long count(Filter filter);

    /** {@code actionTypes} rỗng = mọi loại. */
    record Filter(UUID adminId, List<String> actionTypes, Instant from, Instant to) {
    }

    record Entry(UUID logId, UUID adminId, String actionType, String targetEntity, String targetId,
            Map<String, Object> detail, Instant actedAt) {
    }
}
