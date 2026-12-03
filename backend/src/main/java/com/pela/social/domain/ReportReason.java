package com.pela.social.domain;

import java.util.Locale;
import java.util.Optional;

/** UC-26: lý do báo cáo người dùng (CHECK của user_report.reason). Nhãn hiển thị do client dịch (i18n). */
public enum ReportReason {
    SPAM, OFFENSIVE_NAME, IMPERSONATION, INAPPROPRIATE_AVATAR, OTHER;

    public String code() {
        return name().toLowerCase(Locale.ROOT);
    }

    public boolean requiresNote() {
        return this == OTHER;
    }

    public static Optional<ReportReason> parse(String raw) {
        if (raw == null) {
            return Optional.empty();
        }
        for (ReportReason r : values()) {
            if (r.code().equals(raw.trim())) {
                return Optional.of(r);
            }
        }
        return Optional.empty();
    }
}
