package com.pela.shared.application.port.out;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Một bảng offline của {@code GET /sync/pull} (ADR 0014). Module sở hữu bảng cung cấp bean, module sync chỉ gộp các bảng;
 * nhờ vậy không module nào đọc bảng của module khác.
 */
public interface SyncTablePort {

    /** Tên bảng trong phản hồi, dạng camelCase của bảng trên máy (vd {@code reviewCard}). */
    String table();

    /** Dòng đổi trong phạm vi {@code scope}, sắp theo id, sau {@code afterId} ("" = từ đầu), tối đa {@code limit}. */
    List<SyncRow> changes(SyncScope scope, String afterId, int limit);

    /**
     * @param sinceXid            chỉ dòng có sync_xid từ transaction này; null = kéo toàn bộ
     * @param cardVocabIds        từ của mọi thẻ ôn của learner
     * @param changedCardVocabIds từ của thẻ ôn đổi từ {@code sinceXid}: từ không đổi nhưng máy chưa có
     */
    record SyncScope(UUID userId, String cefrLevel, String sinceXid, List<UUID> cardVocabIds,
            List<UUID> changedCardVocabIds) {

        public boolean full() {
            return sinceXid == null;
        }
    }

    /** @param value null = dòng không còn trong phạm vi (ngừng phát hành, nháp đã nộp…): máy phải xoá */
    record SyncRow(String id, Map<String, Object> value) {
    }
}
