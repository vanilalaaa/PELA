package com.pela.identity.domain;

import java.time.Duration;
import java.time.Instant;

/**
 * BR-32: tên hiển thị đổi tối đa một lần mỗi {@code nameCooldownDays} ngày, username một lần mỗi
 * {@code usernameCooldownDays} ngày. Lần đặt đầu tiên (chưa từng đổi) không phải chờ.
 */
public record ProfileChangePolicy(int nameCooldownDays, int usernameCooldownDays) {

    public ProfileChangePolicy {
        if (nameCooldownDays < 0 || usernameCooldownDays < 0) {
            throw new IllegalArgumentException("cooldown must not be negative");
        }
    }

    /** BR-32 chỉ giới hạn người học: Admin đổi họ tên không phải chờ (UC-17 bước 3). */
    public ProfileChangePolicy forRole(Role role) {
        return role == Role.ADMIN ? new ProfileChangePolicy(0, usernameCooldownDays) : this;
    }

    /** Thời điểm được đổi tên tiếp; null = đổi được ngay. */
    public Instant nameChangeableAt(Instant lastChangedAt, Instant now) {
        return changeableAt(lastChangedAt, nameCooldownDays, now);
    }

    /** Thời điểm được đổi username tiếp; null = đổi được ngay. */
    public Instant usernameChangeableAt(Instant lastChangedAt, Instant now) {
        return changeableAt(lastChangedAt, usernameCooldownDays, now);
    }

    private static Instant changeableAt(Instant lastChangedAt, int days, Instant now) {
        if (lastChangedAt == null) {
            return null;
        }
        Instant at = lastChangedAt.plus(Duration.ofDays(days));
        return now.isBefore(at) ? at : null;
    }
}
