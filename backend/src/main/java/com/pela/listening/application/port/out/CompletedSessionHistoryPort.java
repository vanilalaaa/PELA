package com.pela.listening.application.port.out;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface CompletedSessionHistoryPort {

    /** {@code previousBest}: sao cao nhất của các phiên trước đó cùng learner + bài nghe (0 nếu là lần đầu). */
    record CompletedSession(UUID sessionId, UUID userId, UUID clipId, int stars, int previousBest,
            Instant completedAt) {
    }

    /** Phiên đã hoàn thành, theo completed_at tăng dần. */
    List<CompletedSession> completedSessions();
}
