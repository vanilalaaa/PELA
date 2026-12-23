package com.pela.admin.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** UC-30: nhật ký thao tác Admin, chỉ đọc. */
public interface AdminActivityLogUseCase {

    LogPage list(UUID adminId, String actionType, Instant from, Instant to, int page, int limit);

    /**
     * C15: from/to là ngày theo múi giờ Admin, tính cả hai đầu. {@code actionType}: một hoặc nhiều loại cách nhau
     * bằng dấu phẩy (API-69); trống = mọi loại.
     */
    LogPage search(UUID adminId, String actionType, java.time.LocalDate from, java.time.LocalDate to, int page,
            int limit);

    /**
     * {@code targetLabel}: tên dễ đọc của đối tượng, null khi không có hoặc không còn; không chứa email, nội dung bài viết.
     * {@code detail}: {@code changes [{field, before, after}]}, {@code reason} khi có, và các khoá riêng của từng loại (API-70).
     */
    record LogEntry(UUID logId, UUID adminId, String adminName, String actionType, String targetEntity,
            String targetId, String targetLabel, Map<String, Object> detail, Instant actedAt) {
    }

    record LogPage(List<LogEntry> items, int page, int limit, long total) {
    }
}
