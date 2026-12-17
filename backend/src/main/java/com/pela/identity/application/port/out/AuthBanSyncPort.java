package com.pela.identity.application.port.out;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** K21: tác vụ cấm/gỡ cấm phiên ở Supabase Auth chưa thành công, chờ job thử lại (mỗi user một tác vụ mới nhất). */
public interface AuthBanSyncPort {

    /** Ghi (thay) tác vụ của user. {@code bannedUntil} null với ban = vĩnh viễn; bỏ qua với unban. */
    void markPending(UUID userId, String action, Instant bannedUntil, Instant nextAttemptAt);

    void clear(UUID userId);

    List<PendingSync> due(Instant now, int limit);

    void reschedule(UUID userId, int attempts, Instant nextAttemptAt);

    long count();

    /** {@code action}: ban | unban. */
    record PendingSync(UUID userId, String action, Instant bannedUntil, int attempts) {
    }
}
