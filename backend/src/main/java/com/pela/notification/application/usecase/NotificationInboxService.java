package com.pela.notification.application.usecase;

import com.pela.identity.application.port.in.GetPublicProfilesUseCase.PublicProfile;
import com.pela.identity.application.port.in.UserDirectoryUseCase;
import com.pela.notification.application.port.in.NotificationInboxUseCase;
import com.pela.notification.application.port.out.NotificationReadPort;
import com.pela.notification.application.port.out.NotificationStorePort;
import com.pela.notification.application.port.out.NotificationStorePort.Stored;
import com.pela.notification.domain.NotificationPayload;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.social.application.port.in.FriendVisibilityUseCase;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
public class NotificationInboxService implements NotificationInboxUseCase {

    static final int MAX_LIMIT = 100;

    private final NotificationReadPort reads;
    private final NotificationStorePort store;
    private final ClockPort clock;
    private final FriendVisibilityUseCase visibility;
    private final UserDirectoryUseCase directory;

    public NotificationInboxService(NotificationReadPort reads, NotificationStorePort store, ClockPort clock,
            FriendVisibilityUseCase visibility, UserDirectoryUseCase directory) {
        this.reads = reads;
        this.store = store;
        this.clock = clock;
        this.visibility = visibility;
        this.directory = directory;
    }

    @Override
    public int unreadCount(UUID userId) {
        return reads.unreadCount(userId, hiddenActors(userId));
    }

    @Override
    public InboxPage list(UUID userId, int page, int limit) {
        if (page < 1) {
            throw NotificationErrors.invalid("page", "page must be >= 1");
        }
        if (limit < 1 || limit > MAX_LIMIT) {
            throw NotificationErrors.invalid("limit", "limit must be in 1.." + MAX_LIMIT);
        }
        Set<UUID> hidden = hiddenActors(userId);
        List<Stored> rows = store.page(userId, hidden, (page - 1) * limit, limit);
        Map<UUID, PublicProfile> people = directory.availableProfiles(rows.stream()
                .map(NotificationInboxService::actorId).filter(Objects::nonNull).collect(Collectors.toSet()));
        List<Item> items = rows.stream().map(s -> new Item(s.notificationId(), s.type(), s.payload(),
                actor(people.get(actorId(s))), s.readAt(), s.createdAt())).toList();
        return new InboxPage(items, page, limit, store.count(userId, hidden), reads.unreadCount(userId, hidden));
    }

    private Set<UUID> hiddenActors(UUID userId) {
        Set<UUID> hidden = new HashSet<>(store.actorIds(userId));
        hidden.removeAll(visibility.visibleAmong(userId, hidden));
        return hidden;
    }

    private static UUID actorId(Stored s) {
        return s.payload().get(NotificationPayload.ACTOR_ID) instanceof String id ? UUID.fromString(id) : null;
    }

    private static Actor actor(PublicProfile p) {
        return p == null ? null : new Actor(p.userId(), p.fullName(), p.username(), p.avatarUrl());
    }

    @Override
    public int markRead(UUID userId, List<UUID> notificationIds, boolean all) {
        if (all) {
            store.markAllRead(userId, clock.now());
        } else {
            if (notificationIds == null || notificationIds.isEmpty()) {
                throw NotificationErrors.invalid("notificationIds", "notificationIds is required unless all = true");
            }
            if (notificationIds.size() > MAX_LIMIT) {
                throw NotificationErrors.invalid("notificationIds", "At most " + MAX_LIMIT + " ids");
            }
            store.markRead(userId, notificationIds, clock.now());
        }
        return unreadCount(userId);
    }
}
