package com.pela.social.application.port.out;

import com.pela.social.domain.Friendship;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface FriendshipPort {

    /** Dòng pending hoặc accepted giữa hai người (theo cả hai chiều). */
    Optional<Friendship> activeBetween(UUID a, UUID b);

    Optional<Friendship> findById(UUID friendshipId);

    /** Mọi dòng pending/accepted có {@code userId}. */
    List<Friendship> activeInvolving(UUID userId);

    /** @return false nếu cặp đã có dòng pending/accepted (uq_friendship_pair) */
    boolean insertPending(UUID friendshipId, UUID requesterId, UUID addresseeId, Instant createdAt);

    /** Đổi trạng thái khi dòng còn pending. @return false nếu không còn pending */
    boolean resolvePending(UUID friendshipId, String newStatus);

    /** @return false nếu dòng không còn pending */
    boolean deletePending(UUID friendshipId);

    /** @return false nếu hai người không phải bạn */
    boolean deleteAccepted(UUID a, UUID b);

    int countAccepted(UUID userId);

    /** Xoá mọi dòng (mọi trạng thái) giữa hai người - dùng khi chặn. */
    void deleteAllBetween(UUID a, UUID b);
}
