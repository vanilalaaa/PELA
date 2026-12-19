package com.pela.social.adapter.in.web;

import com.pela.shared.adapter.in.web.CurrentUserId;
import com.pela.social.application.port.in.BlockUseCase;
import com.pela.social.application.port.in.BlockUseCase.BlockedUser;
import com.pela.social.application.port.in.FriendshipUseCase;
import com.pela.social.application.port.in.FriendshipUseCase.PendingRequests;
import com.pela.social.application.port.in.FriendshipUseCase.RelationResult;
import com.pela.social.application.port.in.SocialProfileUseCase;
import com.pela.social.application.port.in.SocialProfileUseCase.MyProfile;
import com.pela.social.application.port.in.SocialProfileUseCase.PublicProfileView;
import com.pela.social.application.port.in.UserCard;
import com.pela.social.application.port.in.UserReportUseCase;
import com.pela.social.application.port.in.UserReportUseCase.ReasonView;
import com.pela.social.application.port.in.UserReportUseCase.ReportReceipt;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Mục 6.2.8: hồ sơ, bạn bè, chặn và báo cáo người dùng (UC-04, UC-05, UC-26). */
@RestController
public class SocialController {

    private final SocialProfileUseCase profiles;
    private final FriendshipUseCase friendships;
    private final BlockUseCase blocks;
    private final UserReportUseCase reports;

    public SocialController(SocialProfileUseCase profiles, FriendshipUseCase friendships, BlockUseCase blocks,
            UserReportUseCase reports) {
        this.profiles = profiles;
        this.friendships = friendships;
        this.blocks = blocks;
        this.reports = reports;
    }

    @GetMapping("/v1/profile/me")
    public MyProfile me(@CurrentUserId UUID userId) {
        return profiles.me(userId);
    }

    @GetMapping("/v1/profile/{targetId}")
    public PublicProfileView profile(@CurrentUserId UUID userId, @PathVariable UUID targetId) {
        return profiles.profile(userId, targetId);
    }

    @GetMapping("/v1/friends")
    public Items<UserCard> friends(@CurrentUserId UUID userId) {
        return new Items<>(friendships.friends(userId));
    }

    @GetMapping("/v1/friends/search")
    public Items<UserCard> search(@CurrentUserId UUID userId, @RequestParam(name = "q", defaultValue = "") String q) {
        return new Items<>(profiles.search(userId, q));
    }

    @GetMapping("/v1/friends/requests")
    public PendingRequests requests(@CurrentUserId UUID userId) {
        return friendships.requests(userId);
    }

    @PostMapping("/v1/friends/requests")
    public RelationResult send(@CurrentUserId UUID userId, @Valid @RequestBody SendRequest body) {
        return friendships.send(userId, body.userId());
    }

    @PostMapping("/v1/friends/requests/{requestId}/respond")
    public RelationResult respond(@CurrentUserId UUID userId, @PathVariable UUID requestId,
            @Valid @RequestBody RespondRequest body) {
        return friendships.respond(userId, requestId, body.action());
    }

    @DeleteMapping("/v1/friends/{otherId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unfriend(@CurrentUserId UUID userId, @PathVariable UUID otherId) {
        friendships.unfriend(userId, otherId);
    }

    @PostMapping("/v1/users/{targetId}/block")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void block(@CurrentUserId UUID userId, @PathVariable UUID targetId) {
        blocks.block(userId, targetId);
    }

    @DeleteMapping("/v1/users/{targetId}/block")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unblock(@CurrentUserId UUID userId, @PathVariable UUID targetId) {
        blocks.unblock(userId, targetId);
    }

    @GetMapping("/v1/users/blocked")
    public Items<BlockedUser> blocked(@CurrentUserId UUID userId) {
        return new Items<>(blocks.blocked(userId));
    }

    @GetMapping("/v1/reports/reasons")
    public Items<ReasonView> reasons() {
        return new Items<>(reports.reasons());
    }

    @PostMapping("/v1/reports")
    public ReportReceipt report(@CurrentUserId UUID userId, @Valid @RequestBody ReportRequest body) {
        return reports.report(userId, body.reportId(), body.userId(), body.reason(), body.note());
    }

    public record Items<T>(List<T> items) {
    }

    public record SendRequest(@NotNull UUID userId) {
    }

    public record RespondRequest(@NotNull String action) {
    }

    public record ReportRequest(@NotNull UUID reportId, @NotNull UUID userId, @NotNull String reason,
            @Size(max = 1000) String note) {
    }
}
