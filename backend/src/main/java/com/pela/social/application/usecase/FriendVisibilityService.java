package com.pela.social.application.usecase;

import com.pela.identity.application.port.in.UserDirectoryUseCase;
import com.pela.social.application.port.in.FriendVisibilityUseCase;
import com.pela.social.application.port.out.FriendshipQueryPort;
import java.util.Collection;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class FriendVisibilityService implements FriendVisibilityUseCase {

    private final FriendshipQueryPort friendships;
    private final UserDirectoryUseCase directory;

    public FriendVisibilityService(FriendshipQueryPort friendships, UserDirectoryUseCase directory) {
        this.friendships = friendships;
        this.directory = directory;
    }

    @Override
    public Set<UUID> visibleFriendIds(UUID userId) {
        return visibleAmong(userId, friendships.acceptedFriendIds(userId));
    }

    @Override
    public Set<UUID> visibleAmong(UUID userId, Collection<UUID> otherIds) {
        if (otherIds.isEmpty()) {
            return Set.of();
        }
        Set<UUID> ids = new HashSet<>(otherIds);
        ids.removeAll(friendships.blockedEitherWay(userId));
        ids.remove(userId);
        // K11, SAF-2: người bị đình chỉ hoặc chờ xoá không hiện
        return directory.availableIds(ids);
    }
}
