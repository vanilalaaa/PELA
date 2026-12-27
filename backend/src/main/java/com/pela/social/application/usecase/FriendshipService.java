package com.pela.social.application.usecase;

import com.pela.identity.application.port.in.GetPublicProfilesUseCase.PublicProfile;
import com.pela.notification.application.port.in.NotifyUseCase;
import com.pela.notification.domain.NotificationType;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.social.application.port.in.FriendshipUseCase;
import com.pela.social.application.port.in.UserCard;
import com.pela.social.application.port.out.FriendshipPort;
import com.pela.social.domain.Friendship;
import com.pela.social.domain.Relation;
import com.pela.social.domain.RequestAction;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class FriendshipService implements FriendshipUseCase {

    private final SocialGraph graph;
    private final FriendshipPort friendships;
    private final ClockPort clock;
    private final IdGeneratorPort ids;
    private final TransactionPort tx;
    private final NotifyUseCase notifications;
    private final FriendsCounter counter;

    public FriendshipService(SocialGraph graph, FriendshipPort friendships, ClockPort clock, IdGeneratorPort ids,
            TransactionPort tx, NotifyUseCase notifications, FriendsCounter counter) {
        this.counter = counter;
        this.notifications = notifications;
        this.graph = graph;
        this.friendships = friendships;
        this.clock = clock;
        this.ids = ids;
        this.tx = tx;
    }

    @Override
    public List<UserCard> friends(UUID userId) {
        SocialGraph.View view = graph.of(userId);
        List<UUID> friendIds = view.byOther().entrySet().stream().filter(e -> e.getValue().isAccepted())
                .map(Map.Entry::getKey).toList();
        return graph.visibleProfiles(view, friendIds).values().stream()
                .sorted(Comparator.comparing(PublicProfile::fullName, String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(PublicProfile::userId))
                .map(p -> graph.card(view, p)).toList();
    }

    @Override
    public PendingRequests requests(UUID userId) {
        SocialGraph.View view = graph.of(userId);
        List<Friendship> pending = view.byOther().values().stream().filter(Friendship::isPending).toList();
        Map<UUID, PublicProfile> profiles = graph.visibleProfiles(view,
                pending.stream().map(f -> f.other(userId)).toList());
        List<RequestItem> incoming = new ArrayList<>();
        List<RequestItem> outgoing = new ArrayList<>();
        pending.stream().sorted(Comparator.comparing(Friendship::createdAt).reversed()).forEach(f -> {
            PublicProfile p = profiles.get(f.other(userId));
            if (p == null) {
                return;
            }
            RequestItem item = new RequestItem(f.id(), graph.card(view, p), f.createdAt());
            (f.relationFor(userId) == Relation.INCOMING ? incoming : outgoing).add(item);
        });
        return new PendingRequests(incoming, outgoing);
    }

    @Override
    public RelationResult send(UUID userId, UUID targetId) {
        if (userId.equals(targetId)) {
            throw SocialErrors.self("CANNOT_FRIEND_SELF");
        }
        SocialGraph.View view = graph.of(userId);
        graph.visible(view, targetId).orElseThrow(SocialErrors::userNotFound);
        RelationResult result = tx.inTransaction(() -> {
            var existing = friendships.activeBetween(userId, targetId);
            if (existing.isPresent()) {
                Friendship f = existing.get();
                if (f.isAccepted()) {
                    throw SocialErrors.alreadyFriends();
                }
                if (f.requesterId().equals(userId)) {
                    throw SocialErrors.requestPending();
                }
                // Người kia đã mời mình: coi như chấp nhận, không tạo lời mời thứ hai
                if (!friendships.resolvePending(f.id(), Friendship.ACCEPTED)) {
                    throw SocialErrors.requestNotPending();
                }
                return new RelationResult(targetId, Relation.FRIEND.json(), f.id());
            }
            UUID id = ids.newId();
            if (!friendships.insertPending(id, userId, targetId, clock.now())) {
                throw SocialErrors.requestPending();
            }
            return new RelationResult(targetId, Relation.OUTGOING.json(), id);
        });
        if (Relation.OUTGOING.json().equals(result.relation())) {
            // CI-2: báo người nhận (chỉ id, client tự lấy hồ sơ); gửi sau khi đã ghi lời mời
            notifications.notify(targetId, NotificationType.FRIEND_REQUEST,
                    Map.of("requestId", result.requestId().toString(), "fromUserId", userId.toString()),
                    "friend_request:" + result.requestId());
        } else {
            counter.changed(userId, targetId);
            notifyAccepted(targetId, userId, result.requestId());
        }
        return result;
    }

    @Override
    public RelationResult respond(UUID userId, UUID requestId, String rawAction) {
        RequestAction action = RequestAction.parse(rawAction)
                .orElseThrow(() -> SocialErrors.invalid("action", "action must be accept, reject or cancel"));
        Friendship f = friendships.findById(requestId).filter(r -> r.involves(userId))
                .orElseThrow(SocialErrors::requestNotFound);
        UUID other = f.other(userId);
        // Có quan hệ chặn hoặc người kia không khả dụng: như không tồn tại
        graph.visible(graph.of(userId), other).orElseThrow(SocialErrors::requestNotFound);
        // K12: sai vai trò → 403, xét trước trạng thái lời mời
        boolean isRequester = f.requesterId().equals(userId);
        if (!action.allowedFor(isRequester)) {
            throw SocialErrors.actionNotAllowed(isRequester);
        }
        if (!f.isPending()) {
            throw SocialErrors.requestNotPending();
        }
        boolean done = switch (action) {
            case ACCEPT -> friendships.resolvePending(requestId, Friendship.ACCEPTED);
            case REJECT -> friendships.resolvePending(requestId, Friendship.REJECTED);
            case CANCEL -> friendships.deletePending(requestId);
        };
        if (!done) {
            throw SocialErrors.requestNotPending();
        }
        if (action == RequestAction.ACCEPT) {
            counter.changed(userId, other);
            notifyAccepted(other, userId, requestId);
        }
        return action == RequestAction.ACCEPT
                ? new RelationResult(other, Relation.FRIEND.json(), requestId)
                : new RelationResult(other, Relation.NONE.json(), null);
    }

    /** Báo người gửi lời mời; quan hệ đã lưu nên lỗi thông báo chỉ được ghi log. */
    private void notifyAccepted(UUID requesterId, UUID accepterId, UUID requestId) {
        tx.afterCommit(() -> notifications.notify(requesterId, NotificationType.FRIEND_ACCEPTED,
                Map.of("requestId", requestId.toString(), "fromUserId", accepterId.toString()),
                "friend_accepted:" + requestId));
    }

    @Override
    public void unfriend(UUID userId, UUID otherId) {
        if (friendships.deleteAccepted(userId, otherId)) {
            counter.changed(userId, otherId);
        }
    }
}
