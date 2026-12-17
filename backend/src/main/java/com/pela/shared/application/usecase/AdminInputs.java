package com.pela.shared.application.usecase;

import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.domain.Paging;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Lỗi 422 chung cho các danh sách và thao tác Admin. */
public final class AdminInputs {

    private AdminInputs() {
    }

    public static ValidationFailedException invalid(String field, String message) {
        return new ValidationFailedException("VALIDATION_FAILED", message,
                List.of(Map.of("field", field, "message", message)));
    }

    public static void requirePaging(int page, int limit) {
        Paging.invalidField(page, limit).ifPresent(f -> {
            throw invalid(f, "page must be >= 1 and limit in 1.." + Paging.MAX_LIMIT);
        });
    }

    public static final String TIMEZONE_SETTING = "admin.dashboard_timezone";

    /** Múi giờ chia ngày của các màn Admin (C15). */
    public static ZoneId zone(SettingsPort settings) {
        return ZoneId.of(settings.string(TIMEZONE_SETTING).orElse("Asia/Ho_Chi_Minh"));
    }

    /**
     * C15: {@code from}, {@code to} là ngày theo múi giờ Admin, tính cả hai đầu; thiếu một đầu = không giới hạn;
     * {@code from > to} → 422. Trả khoảng nửa mở [from, to + 1 ngày).
     */
    public static DateRange dateRange(LocalDate from, LocalDate to, ZoneId zone) {
        if (from != null && to != null && from.isAfter(to)) {
            throw invalid("from", "from must not be after to");
        }
        return new DateRange(from == null ? null : from.atStartOfDay(zone).toInstant(),
                to == null ? null : to.plusDays(1).atStartOfDay(zone).toInstant());
    }

    /**
     * C1b: {@code sort=trường:asc|desc}; trường phải thuộc {@code allowed}, sai → 422. null/trống → {@code fallback}.
     */
    public static Sort sort(String raw, Set<String> allowed, Sort fallback) {
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        String[] parts = raw.split(":", -1);
        if (parts.length != 2 || !allowed.contains(parts[0])
                || !(parts[1].equals("asc") || parts[1].equals("desc"))) {
            throw invalid("sort", "sort must be field:asc|desc with field in " + allowed);
        }
        return new Sort(parts[0], parts[1].equals("asc"));
    }

    /** {@code include=counts}; giá trị khác → 422. */
    public static boolean includeCounts(String include) {
        if (include == null || include.isBlank()) {
            return false;
        }
        if (!include.equals("counts")) {
            throw invalid("include", "include must be counts");
        }
        return true;
    }

    /** null ở một đầu = không giới hạn. {@code toExclusive}: đầu ngày sau {@code to}. */
    public record DateRange(Instant fromInclusive, Instant toExclusive) {
    }

    public record Sort(String field, boolean ascending) {
    }
}
