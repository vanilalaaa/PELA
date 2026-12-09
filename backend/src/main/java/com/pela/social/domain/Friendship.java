package com.pela.social.domain;

import java.time.Instant;
import java.util.UUID;

/** Một dòng friendship: {@code requesterId} gửi lời mời cho {@code addresseeId}. */
public record Friendship(UUID id, UUID requesterId, UUID addresseeId, String status, Instant createdAt) {

    public static final String PENDING = "pending";
    public static final String ACCEPTED = "accepted";
    public static final String REJECTED = "rejected";

    public boolean involves(UUID userId) {
        return requesterId.equals(userId) || addresseeId.equals(userId);
    }

    public UUID other(UUID me) {
        return requesterId.equals(me) ? addresseeId : requesterId;
    }

    public boolean isPending() {
        return PENDING.equals(status);
    }

    public boolean isAccepted() {
        return ACCEPTED.equals(status);
    }

    /** Quan hệ nhìn từ phía {@code me}; dòng đã từ chối coi như không có quan hệ. */
    public Relation relationFor(UUID me) {
        if (isAccepted()) {
            return Relation.FRIEND;
        }
        if (isPending()) {
            return requesterId.equals(me) ? Relation.OUTGOING : Relation.INCOMING;
        }
        return Relation.NONE;
    }
}
