package com.pela.social.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** UC-05: danh sách bạn, lời mời, kết bạn, huỷ kết bạn. */
public interface FriendshipUseCase {

    List<UserCard> friends(UUID userId);

    PendingRequests requests(UUID userId);

    /**
     * Gửi lời mời. Người kia đã mời mình thì coi là chấp nhận. 404 USER_NOT_FOUND, 409 REQUEST_PENDING,
     * 409 ALREADY_FRIENDS, 422 CANNOT_FRIEND_SELF.
     */
    RelationResult send(UUID userId, UUID targetId);

    /** action: accept | reject (người nhận), cancel (người gửi). 404 REQUEST_NOT_FOUND, 409 REQUEST_NOT_PENDING. */
    RelationResult respond(UUID userId, UUID requestId, String action);

    /** Huỷ kết bạn, không báo cho người kia; không phải bạn thì không làm gì. */
    void unfriend(UUID userId, UUID otherId);

    record RequestItem(UUID requestId, UserCard user, Instant createdAt) {
    }

    record PendingRequests(List<RequestItem> incoming, List<RequestItem> outgoing) {
    }

    record RelationResult(UUID userId, String relation, UUID requestId) {
    }
}
