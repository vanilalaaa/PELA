package com.pela.social.application.port.out;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface UserReportPort {

    Optional<StoredReport> findById(UUID reportId);

    boolean hasOpen(UUID reporterId, UUID targetId);

    /** @return false nếu trùng report_id hoặc đã có báo cáo đang mở cho cặp này */
    boolean insert(UUID reportId, UUID reporterId, UUID targetId, String reason, String note, Instant createdAt);

    /** {@code closed}: false = open, true = actioned/dismissed. Mới nhất trước. */
    java.util.List<AdminRow> page(boolean closed, int offset, int limit);

    long count(boolean closed);

    Optional<AdminRow> findRow(UUID reportId);

    java.util.List<AdminRow> aboutTarget(UUID targetId, int limit);

    int openCountAbout(UUID targetId);

    /** Đóng mọi báo cáo đang mở về người này là actioned. @return id đã đóng */
    java.util.List<UUID> actionAllOpenAbout(UUID targetId, String action, Integer banDays, UUID adminId, Instant at);

    /** @return false nếu báo cáo không còn mở */
    boolean dismiss(UUID reportId, UUID adminId, Instant at);

    record AdminRow(UUID reportId, UUID reporterId, UUID targetId, String reason, String note, String status,
            String action, Integer banDays, UUID resolvedBy, Instant resolvedAt, Instant createdAt) {
    }

    record StoredReport(UUID reportId, UUID reporterId, UUID targetId, String status, Instant createdAt) {
    }
}
