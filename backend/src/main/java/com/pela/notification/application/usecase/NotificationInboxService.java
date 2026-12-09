package com.pela.notification.application.usecase;

import com.pela.notification.application.port.in.NotificationInboxUseCase;
import com.pela.notification.application.port.out.NotificationReadPort;
import com.pela.notification.application.port.out.NotificationStorePort;
import com.pela.shared.application.port.out.ClockPort;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class NotificationInboxService implements NotificationInboxUseCase {

    static final int MAX_LIMIT = 100;

    private final NotificationReadPort reads;
    private final NotificationStorePort store;
    private final ClockPort clock;

    public NotificationInboxService(NotificationReadPort reads, NotificationStorePort store, ClockPort clock) {
        this.reads = reads;
        this.store = store;
        this.clock = clock;
    }

    @Override
    public int unreadCount(UUID userId) {
        return reads.unreadCount(userId);
    }

    @Override
    public InboxPage list(UUID userId, int page, int limit) {
        if (page < 1) {
            throw NotificationErrors.invalid("page", "page must be >= 1");
        }
        if (limit < 1 || limit > MAX_LIMIT) {
            throw NotificationErrors.invalid("limit", "limit must be in 1.." + MAX_LIMIT);
        }
        List<Item> items = store.page(userId, (page - 1) * limit, limit).stream()
                .map(s -> new Item(s.notificationId(), s.type(), s.payload(), s.readAt(), s.createdAt())).toList();
        return new InboxPage(items, page, limit, store.count(userId), reads.unreadCount(userId));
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
        return reads.unreadCount(userId);
    }
}
