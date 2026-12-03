package com.pela.social.application.port.out;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface UserReportPort {

    Optional<StoredReport> findById(UUID reportId);

    boolean hasOpen(UUID reporterId, UUID targetId);

    /** @return false nếu trùng report_id hoặc đã có báo cáo đang mở cho cặp này */
    boolean insert(UUID reportId, UUID reporterId, UUID targetId, String reason, String note, Instant createdAt);

    record StoredReport(UUID reportId, UUID reporterId, UUID targetId, String status, Instant createdAt) {
    }
}
