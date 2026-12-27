package com.pela.sync.application.port.in;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** UC-14, Offline.Prefetch, ADR 0014: kéo thay đổi của các bảng offline từ cursor. */
public interface SyncPullUseCase {

    /**
     * @param cursor cursor của lần trước, null = lần đầu. Không đọc được, quá cũ, của tài khoản khác hoặc của cấp độ cũ
     *               → kéo lại toàn bộ với {@code reset = true}
     */
    PullResult pull(UUID userId, String cursor, int limit);

    /** {@code created} luôn rỗng: server trả mọi bản ghi mới hoặc đổi trong {@code updated}. */
    record TableChanges(List<Map<String, Object>> created, List<Map<String, Object>> updated, List<String> deleted) {
    }

    /** K37: cấu hình sinh Challenge offline, theo whitelist. */
    record Config(String version, Map<String, Object> values) {
    }

    record PullResult(String cursor, boolean hasMore, boolean reset, Config config,
            Map<String, TableChanges> changes) {
    }
}
