package com.pela.identity.adapter.in.web;

import com.pela.identity.application.port.in.AvatarUrlUseCase;
import com.pela.identity.application.port.in.GetCurrentUserUseCase;
import com.pela.identity.domain.UserAccount;
import com.pela.onboarding.application.port.in.OnboardingStatusUseCase;
import com.pela.shared.adapter.in.web.CurrentUserId;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class MeController {

    private final GetCurrentUserUseCase currentUser;
    private final OnboardingStatusUseCase onboarding;
    private final AvatarUrlUseCase avatars;

    public MeController(GetCurrentUserUseCase currentUser, OnboardingStatusUseCase onboarding,
            AvatarUrlUseCase avatars) {
        this.currentUser = currentUser;
        this.onboarding = onboarding;
        this.avatars = avatars;
    }

    /** API-1: kèm trạng thái onboarding để app mở lại đúng màn. */
    @GetMapping("/v1/me")
    public MeResponse me(@CurrentUserId UUID userId) {
        UserAccount account = currentUser.currentUser(userId);
        var status = onboarding.status(userId);
        return MeResponse.of(account, avatars.displayUrl(account.avatarUrl()), status.step().code(),
                status.orientedLevel() == null ? null : status.orientedLevel().name());
    }

    /** Admin web gọi để xác nhận quyền Admin (đi qua AdminAccessInterceptor như mọi /v1/admin/**). */
    @GetMapping("/v1/admin/me")
    public MeResponse adminMe(@CurrentUserId UUID userId) {
        UserAccount account = currentUser.currentUser(userId);
        return MeResponse.of(account, avatars.displayUrl(account.avatarUrl()), null, null);
    }

    public record MeResponse(UUID userId, String email, String fullName, String username, String avatarUrl,
            String role, String status, String cefrLevel, String timezone, String onboardingStatus,
            String orientedLevel) {

        static MeResponse of(UserAccount account, String avatarUrl, String onboardingStatus, String orientedLevel) {
            return new MeResponse(account.userId(), account.email(), account.fullName(), account.username(),
                    avatarUrl, account.role().dbValue(), account.status().dbValue(), account.cefrLevel(),
                    account.timezone(), onboardingStatus, orientedLevel);
        }
    }
}
