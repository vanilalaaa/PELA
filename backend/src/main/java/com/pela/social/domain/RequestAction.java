package com.pela.social.domain;

import java.util.Locale;
import java.util.Optional;

/** Phản hồi lời mời: người nhận accept/reject, người gửi cancel (UC-05). */
public enum RequestAction {
    ACCEPT, REJECT, CANCEL;

    public static Optional<RequestAction> parse(String raw) {
        if (raw == null) {
            return Optional.empty();
        }
        try {
            return Optional.of(valueOf(raw.trim().toUpperCase(Locale.ROOT)));
        } catch (IllegalArgumentException ex) {
            return Optional.empty();
        }
    }

    /** Người gửi chỉ được huỷ; người nhận chỉ được chấp nhận hoặc từ chối. */
    public boolean allowedFor(boolean isRequester) {
        return isRequester == (this == CANCEL);
    }
}
