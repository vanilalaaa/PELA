package com.pela.sync.application.port.out;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/** Bảng sync_conflict. */
public interface SyncConflictPort {

    record NewConflict(UUID conflictId, UUID userId, String entityType, UUID entityId,
            Map<String, Object> losingVersion, Instant resolvedAt, Instant expiresAt) {

        @Override
        public String toString() {
            return "NewConflict[" + conflictId + ", " + entityType + ", " + entityId + "]";
        }
    }

    void insert(NewConflict conflict);

    int deleteExpired(Instant now);
}
