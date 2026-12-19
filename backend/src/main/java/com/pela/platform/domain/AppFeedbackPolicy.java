package com.pela.platform.domain;

import java.util.Map;
import java.util.Optional;
import java.util.Set;

/** UC-28, UC-31: giới hạn theo cột app_rating / app_report. Trả tên trường sai đầu tiên. */
public final class AppFeedbackPolicy {

    public static final int COMMENT_MAX = 500;
    public static final int APP_VERSION_MAX = 20;
    public static final int MESSAGE_MAX = 1000;
    public static final int CONTEXT_VALUE_MAX = 100;
    public static final Set<String> CATEGORIES = Set.of("bug", "wrong_content", "suggestion", "other");
    public static final Set<String> SOURCES = Set.of("settings", "shake");
    /** Ngữ cảnh tự đính kèm (UC-31): màn hình, phiên bản app, thiết bị, hệ điều hành. */
    public static final Set<String> CONTEXT_KEYS = Set.of("screen", "appVersion", "device", "os");

    private AppFeedbackPolicy() {
    }

    public static Optional<String> checkRating(Integer stars, String comment, String appVersion) {
        if (stars == null || stars < 1 || stars > 5) {
            return Optional.of("stars");
        }
        if (comment != null && comment.codePointCount(0, comment.length()) > COMMENT_MAX) {
            return Optional.of("comment");
        }
        if (appVersion != null && appVersion.length() > APP_VERSION_MAX) {
            return Optional.of("appVersion");
        }
        return Optional.empty();
    }

    public static Optional<String> checkReport(String category, String message, String source,
            Map<String, String> context) {
        if (category == null || !CATEGORIES.contains(category)) {
            return Optional.of("category");
        }
        if (message == null || message.isBlank() || message.codePointCount(0, message.length()) > MESSAGE_MAX) {
            return Optional.of("message");
        }
        if (source == null || !SOURCES.contains(source)) {
            return Optional.of("source");
        }
        if (context != null) {
            for (var e : context.entrySet()) {
                if (!CONTEXT_KEYS.contains(e.getKey()) || e.getValue() == null
                        || e.getValue().length() > CONTEXT_VALUE_MAX) {
                    return Optional.of("context");
                }
            }
        }
        return Optional.empty();
    }
}
