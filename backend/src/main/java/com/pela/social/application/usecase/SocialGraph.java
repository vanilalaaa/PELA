package com.pela.social.application.usecase;

import com.pela.identity.application.port.in.GetPublicProfilesUseCase.PublicProfile;
import com.pela.identity.application.port.in.UserDirectoryUseCase;
import com.pela.social.application.port.in.UserCard;
import com.pela.social.application.port.out.FriendshipPort;
import com.pela.social.application.port.out.FriendshipQueryPort;
import com.pela.social.domain.Friendship;
import com.pela.social.domain.Relation;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Quan hệ của một người xem: bạn bè/lời mời, danh sách chặn hai chiều, người dùng khả dụng. */
@Component
class SocialGraph {

    private final FriendshipPort friendships;
    private final FriendshipQueryPort query;
    private final UserDirectoryUseCase directory;

    SocialGraph(FriendshipPort friendships, FriendshipQueryPort query, UserDirectoryUseCase directory) {
        this.friendships = friendships;
        this.query = query;
        this.directory = directory;
    }

    View of(UUID viewerId) {
        Map<UUID, Friendship> byOther = new HashMap<>();
        for (Friendship f : friendships.activeInvolving(viewerId)) {
            byOther.put(f.other(viewerId), f);
        }
        return new View(viewerId, byOther, query.blockedEitherWay(viewerId));
    }

    /** Người dùng khả dụng và không có quan hệ chặn với người xem. */
    Optional<PublicProfile> visible(View view, UUID targetId) {
        if (view.blocked().contains(targetId)) {
            return Optional.empty();
        }
        return directory.available(targetId);
    }

    Map<UUID, PublicProfile> visibleProfiles(View view, java.util.Collection<UUID> ids) {
        List<UUID> allowed = ids.stream().filter(id -> !view.blocked().contains(id)).toList();
        return directory.availableProfiles(allowed);
    }

    UserCard card(View view, PublicProfile p) {
        Friendship f = view.byOther().get(p.userId());
        Relation relation = p.userId().equals(view.viewerId()) ? Relation.SELF
                : f == null ? Relation.NONE : f.relationFor(view.viewerId());
        return new UserCard(p.userId(), p.fullName(), p.username(), p.avatarUrl(), p.cefrLevel(), relation.json(),
                f == null ? null : f.id());
    }

    record View(UUID viewerId, Map<UUID, Friendship> byOther, Set<UUID> blocked) {
    }
}
