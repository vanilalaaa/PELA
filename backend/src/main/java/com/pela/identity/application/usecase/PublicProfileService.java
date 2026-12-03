package com.pela.identity.application.usecase;

import com.pela.identity.application.port.in.GetPublicProfilesUseCase;
import com.pela.identity.application.port.out.PublicProfilePort;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class PublicProfileService implements GetPublicProfilesUseCase {

    private final PublicProfilePort profiles;

    public PublicProfileService(PublicProfilePort profiles) {
        this.profiles = profiles;
    }

    @Override
    public Map<UUID, PublicProfile> publicProfiles(Collection<UUID> userIds) {
        Map<UUID, PublicProfile> out = new HashMap<>();
        if (userIds.isEmpty()) {
            return out;
        }
        profiles.findPublicProfiles(userIds).forEach(p -> out.put(p.userId(), p));
        return out;
    }
}
