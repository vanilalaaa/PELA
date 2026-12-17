package com.pela.notification.adapter.out.persistence;

import com.pela.notification.domain.NotificationPayload;
import java.util.Collection;
import java.util.UUID;
import java.util.stream.Collectors;

/** Điều kiện SQL bỏ thông báo đến từ người bị ẩn (K18); tham số là mảng text. */
final class HiddenActors {

    static final String CONDITION = " AND (payload ->> '" + NotificationPayload.ACTOR_ID + "' IS NULL OR payload ->> '"
            + NotificationPayload.ACTOR_ID + "' <> ALL (CAST(? AS text[])))";

    private HiddenActors() {
    }

    static String parameter(Collection<UUID> ids) {
        return ids.stream().map(UUID::toString).collect(Collectors.joining(",", "{", "}"));
    }
}
