package com.pela.identity.application.port.out;

import com.pela.identity.application.port.in.GetPublicProfilesUseCase.PublicProfile;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface PublicProfilePort {

    List<PublicProfile> findPublicProfiles(Collection<UUID> userIds);

    /** Chỉ learner status = 'active'. */
    List<PublicProfile> findActiveLearners(Collection<UUID> userIds);

    /** Có tài khoản learner, bất kể trạng thái. */
    boolean learnerExists(UUID userId);

    List<com.pela.identity.application.port.in.UserDirectoryUseCase.LearnerZone> activeLearnerZones(UUID afterUserId,
            int limit);

    List<UUID> activeLearnersAtLevel(String cefrLevel, UUID afterUserId, int limit);

    List<PublicProfile> searchActiveLearners(String normalizedQuery, Collection<UUID> excludeIds, int limit);
}
