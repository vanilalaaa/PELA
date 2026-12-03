package com.pela.social.application.port.out;

import java.util.Set;
import java.util.UUID;

public interface FriendshipQueryPort {

    Set<UUID> acceptedFriendIds(UUID userId);

    /** Người learner chặn hoặc chặn learner. */
    Set<UUID> blockedEitherWay(UUID userId);
}
