package com.pela.identity.application.port.in;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;

/** Hồ sơ công khai (Profile.View.Public): không có email hay dữ liệu riêng tư. Dùng cho bảng xếp hạng. */
public interface GetPublicProfilesUseCase {

    record PublicProfile(UUID userId, String fullName, String username, String avatarUrl, String cefrLevel) {
    }

    Map<UUID, PublicProfile> publicProfiles(Collection<UUID> userIds);
}
