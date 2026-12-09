package com.pela.social.application.port.in;

import com.pela.gamification.application.port.in.LeaderboardUseCase.FeaturedBadge;
import java.util.List;
import java.util.UUID;

/** UC-04 GET /profile/me, UC-05 GET /profile/{userId} và tìm kiếm người dùng (BR-31, SAF-2). */
public interface SocialProfileUseCase {

    MyProfile me(UUID userId);

    /** 404 USER_NOT_FOUND khi không tồn tại, không khả dụng hoặc có quan hệ chặn. */
    PublicProfileView profile(UUID viewerId, UUID targetId);

    /** 422 khi từ khoá ngắn hơn {@code social.search_min_chars}. */
    List<UserCard> search(UUID viewerId, String query);

    record MyProfile(UUID userId, String fullName, String username, String avatarUrl, String cefrLevel,
            int starTotal, int currentStreak, int wordsLearned, int friendCount, int pendingRequestCount,
            List<FeaturedBadge> featuredBadges) {
    }

    record PublicProfileView(UUID userId, String fullName, String username, String avatarUrl, String cefrLevel,
            int currentStreak, List<FeaturedBadge> featuredBadges, String relation, UUID requestId) {
    }
}
