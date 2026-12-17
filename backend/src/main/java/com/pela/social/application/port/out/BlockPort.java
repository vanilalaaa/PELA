package com.pela.social.application.port.out;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface BlockPort {

    void block(UUID blockerId, UUID blockedId, Instant at);

    void unblock(UUID blockerId, UUID blockedId);

    /** Người do {@code blockerId} chặn, mới nhất trước. */
    List<BlockEntry> blockedBy(UUID blockerId);

    record BlockEntry(UUID userId, Instant blockedAt) {
    }
}
