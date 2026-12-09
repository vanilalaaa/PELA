package com.pela.social.application.usecase;

import com.pela.identity.application.port.in.GetPublicProfilesUseCase;
import com.pela.identity.application.port.in.GetPublicProfilesUseCase.PublicProfile;
import com.pela.identity.application.port.in.UserDirectoryUseCase;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.social.application.port.in.BlockUseCase;
import com.pela.social.application.port.out.BlockPort;
import com.pela.social.application.port.out.BlockPort.BlockEntry;
import com.pela.social.application.port.out.FriendshipPort;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class BlockService implements BlockUseCase {

    private final BlockPort blocks;
    private final FriendshipPort friendships;
    private final UserDirectoryUseCase directory;
    private final GetPublicProfilesUseCase profiles;
    private final ClockPort clock;
    private final TransactionPort tx;

    public BlockService(BlockPort blocks, FriendshipPort friendships, UserDirectoryUseCase directory,
            GetPublicProfilesUseCase profiles, ClockPort clock, TransactionPort tx) {
        this.blocks = blocks;
        this.friendships = friendships;
        this.directory = directory;
        this.profiles = profiles;
        this.clock = clock;
        this.tx = tx;
    }

    @Override
    public void block(UUID userId, UUID targetId) {
        if (userId.equals(targetId)) {
            throw SocialErrors.self("CANNOT_BLOCK_SELF");
        }
        // Chặn được cả người đã chặn mình; chỉ cần tài khoản còn khả dụng
        directory.available(targetId).orElseThrow(SocialErrors::userNotFound);
        tx.inTransaction(() -> {
            friendships.deleteAllBetween(userId, targetId);
            blocks.block(userId, targetId, clock.now());
            return null;
        });
    }

    @Override
    public void unblock(UUID userId, UUID targetId) {
        blocks.unblock(userId, targetId);
    }

    @Override
    public List<BlockedUser> blocked(UUID userId) {
        List<BlockEntry> entries = blocks.blockedBy(userId);
        Map<UUID, PublicProfile> byId = profiles.publicProfiles(entries.stream().map(BlockEntry::userId).toList());
        return entries.stream().filter(e -> byId.containsKey(e.userId())).map(e -> {
            PublicProfile p = byId.get(e.userId());
            return new BlockedUser(p.userId(), p.fullName(), p.username(), p.avatarUrl(), e.blockedAt());
        }).toList();
    }
}
