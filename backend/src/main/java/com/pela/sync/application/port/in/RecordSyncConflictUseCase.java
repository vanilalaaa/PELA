package com.pela.sync.application.port.in;

import java.util.Map;
import java.util.UUID;

/**
 * Offline.Sync.Conflict, DI-4: giữ lại bản thua của một xung đột (bản ghi sau thắng). Gọi trong cùng transaction với thao
 * tác ghi đè.
 */
public interface RecordSyncConflictUseCase {

    void record(UUID userId, String entityType, UUID entityId, Map<String, Object> losingVersion);
}
