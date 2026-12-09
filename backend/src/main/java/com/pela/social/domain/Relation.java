package com.pela.social.domain;

import java.util.Locale;

/** Quan hệ giữa người xem và một người dùng khác (UC-05). */
public enum Relation {
    SELF, NONE, FRIEND, OUTGOING, INCOMING;

    public String json() {
        return name().toLowerCase(Locale.ROOT);
    }
}
