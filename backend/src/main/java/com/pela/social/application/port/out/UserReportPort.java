package com.pela.social.application.port.out;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface UserReportPort {

    Optional<StoredReport> findById(UUID reportId);

    boolean hasOpen(UUID reporterId, UUID targetId);

    /** @return false nếu trùng report_id hoặc đã có báo cáo đang mở cho cặp này */
    boolean insert(UUID reportId, UUID reporterId, UUID targetId, String reason, String note, Instant createdAt);

    java.util.List<AdminRow> page(ReportFilter filter, int offset, int limit);

    long count(ReportFilter filter);

    /** Số báo cáo open / closed (không theo bộ lọc, C2). */
    java.util.Map<String, Long> countByStatus();

    long countAbout(UUID targetId);

    java.util.List<AdminRow> byReporter(UUID reporterId, int limit);

    long countByReporter(UUID reporterId);

    Optional<AdminRow> findRow(UUID reportId);

    java.util.List<AdminRow> aboutTarget(UUID targetId, int limit);

    int openCountAbout(UUID targetId);

    /** Đóng mọi báo cáo đang mở về người này là actioned. @return id đã đóng */
    java.util.List<UUID> actionAllOpenAbout(UUID targetId, String action, Integer banDays, UUID adminId, Instant at);

    /** @return false nếu báo cáo không còn mở */
    boolean dismiss(UUID reportId, UUID adminId, Instant at);

    /** DI-7: xoá báo cáo đã đóng trước {@code before}; trả số dòng đã xoá. */
    int deleteClosedBefore(Instant before);

    /** report_id → người bị báo cáo; báo cáo không còn thì không có khoá. */
    java.util.Map<UUID, UUID> targets(java.util.Collection<UUID> reportIds);

    record AdminRow(UUID reportId, UUID reporterId, UUID targetId, String reason, String note, String status,
            String action, Integer banDays, UUID resolvedBy, Instant resolvedAt, Instant createdAt) {
    }

    /** {@code closed}: false = open, true = actioned/dismissed. from/to null = không giới hạn (to là mốc loại trừ). */
    record ReportFilter(boolean closed, String reason, Instant from, Instant to, boolean ascending) {
    }

    record StoredReport(UUID reportId, UUID reporterId, UUID targetId, String status, Instant createdAt) {
    }
}
