package com.pela.social.application.usecase;

import com.pela.social.application.port.in.FriendVisibilityUseCase;
import com.pela.social.application.port.out.FriendshipQueryPort;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class FriendVisibilityService implements FriendVisibilityUseCase {

    private final FriendshipQueryPort friendships;

    public FriendVisibilityService(FriendshipQueryPort friendships) {
        this.friendships = friendships;
    }

    @Override
    public Set<UUID> visibleFriendIds(UUID userId) {
        Set<UUID> ids = new HashSet<>(friendships.acceptedFriendIds(userId));
        ids.removeAll(friendships.blockedEitherWay(userId));
        ids.remove(userId);
        return ids;
    }
}
