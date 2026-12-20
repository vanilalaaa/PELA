package com.pela.sync.application.port.out;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Mốc thay đổi và dấu xoá (sync_tombstone). */
public interface SyncChangePort {

    /**
     * Mốc của snapshot hiện tại: mọi transaction trước mốc đã kết thúc, nên lần kéo sau bắt đầu từ mốc này không sót
     * bản ghi của transaction commit muộn.
     */
    String horizon();

    /** Cursor lớn hơn mọi transaction đã cấp: DB đã được khôi phục từ bản sao, cursor không còn dùng được. */
    boolean isAhead(String xid);

    /** @param key khoá sắp xếp, dùng làm afterKey của trang sau */
    record Tombstone(String key, String table, String id) {
    }

    /** Dấu xoá của nội dung chung và của learner từ {@code sinceXid}, sắp theo key. */
    List<Tombstone> tombstones(UUID userId, String sinceXid, String afterKey, int limit);

    int deleteTombstonesBefore(Instant cutoff);
}
