package com.pela.sync.application.port.out;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Bảng sync_log. Không ghi nội dung bản ghi. */
public interface SyncLogPort {

    /** Phiên vẫn được chấm nhưng không nối streak vì làm trước mốc mà giờ mới gửi (K36). */
    record StreakExclusion(UUID sessionId, Instant completedAt, Instant baseline) {
    }

    /** Ghi dòng ở trạng thái failed, chưa có giờ kết thúc; {@link #finish} cập nhật khi xong lô. */
    void start(UUID syncId, UUID userId, String deviceId, Instant startedAt, int received, boolean hasMore);

    void finish(UUID syncId, String status, int synced, Instant completedAt, List<StreakExclusion> exclusions);

    /** sync_started_at gần nhất của thiết bị mà cả lô success và đã gửi hết outbox. */
    Optional<Instant> lastDrainedAt(UUID userId, String deviceId);

    int deleteBefore(Instant cutoff);
}
