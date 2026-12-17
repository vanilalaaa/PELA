package com.pela.identity.application.usecase;

import com.pela.identity.application.port.in.GetPublicProfilesUseCase;
import com.pela.identity.application.port.in.UserDirectoryUseCase;
import com.pela.identity.application.port.out.PublicProfilePort;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** Hồ sơ công khai; ảnh đại diện trả dạng URL ký tạm (bucket riêng tư). */
@Service
public class PublicProfileService implements GetPublicProfilesUseCase, UserDirectoryUseCase {

    private final PublicProfilePort profiles;
    private final AvatarLinks avatars;

    public PublicProfileService(PublicProfilePort profiles, AvatarLinks avatars) {
        this.profiles = profiles;
        this.avatars = avatars;
    }

    @Override
    public Map<UUID, PublicProfile> publicProfiles(Collection<UUID> userIds) {
        if (userIds.isEmpty()) {
            return new LinkedHashMap<>();
        }
        return index(profiles.findPublicProfiles(userIds));
    }

    @Override
    public Optional<PublicProfile> available(UUID userId) {
        return Optional.ofNullable(availableProfiles(List.of(userId)).get(userId));
    }

    @Override
    public Map<UUID, PublicProfile> availableProfiles(Collection<UUID> userIds) {
        if (userIds.isEmpty()) {
            return new LinkedHashMap<>();
        }
        return index(profiles.findActiveLearners(userIds));
    }

    @Override
    public Set<UUID> availableIds(Collection<UUID> userIds) {
        return profiles.findActiveLearners(userIds).stream().map(PublicProfile::userId)
                .collect(java.util.stream.Collectors.toSet());
    }

    @Override
    public Optional<String> availableName(UUID userId) {
        return profiles.findActiveLearners(List.of(userId)).stream().map(PublicProfile::fullName)
                .filter(java.util.Objects::nonNull).findFirst();
    }

    @Override
    public boolean learnerExists(UUID userId) {
        return profiles.learnerExists(userId);
    }

    @Override
    public List<PublicProfile> search(String normalizedQuery, Set<UUID> excludeIds, int limit) {
        return profiles.searchActiveLearners(normalizedQuery, excludeIds, limit).stream().map(this::signed).toList();
    }

    @Override
    public List<LearnerZone> activeLearnerZones(UUID afterUserId, int limit) {
        return profiles.activeLearnerZones(afterUserId, limit);
    }

    @Override
    public List<UUID> activeLearnersAtLevel(String cefrLevel, UUID afterUserId, int limit) {
        return profiles.activeLearnersAtLevel(cefrLevel, afterUserId, limit);
    }

    private Map<UUID, PublicProfile> index(List<PublicProfile> list) {
        Map<UUID, PublicProfile> out = new LinkedHashMap<>();
        list.forEach(p -> out.put(p.userId(), signed(p)));
        return out;
    }

    private PublicProfile signed(PublicProfile p) {
        return new PublicProfile(p.userId(), p.fullName(), p.username(), avatars.displayUrl(p.avatarUrl()),
                p.cefrLevel());
    }
}
