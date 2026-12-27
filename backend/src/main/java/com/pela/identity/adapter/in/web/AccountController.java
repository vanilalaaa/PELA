package com.pela.identity.adapter.in.web;

import com.pela.identity.application.port.in.AccountUseCase;
import com.pela.identity.application.port.in.AccountSecurityUseCase;
import com.pela.identity.application.port.in.DeleteAccountUseCase;
import java.time.Instant;
import org.springframework.web.bind.annotation.DeleteMapping;
import com.pela.identity.application.port.in.AccountUseCase.AccountView;
import com.pela.identity.application.port.in.AccountUseCase.ProfileRules;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;
import com.pela.shared.adapter.in.web.CurrentUserId;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import java.io.IOException;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;

/** UC-04: tài khoản của chính người gọi (userId lấy từ JWT, SEC-4). */
@RestController
@RequestMapping("/v1/account")
public class AccountController {

    private final AccountUseCase account;
    private final AccountSecurityUseCase security;
    private final DeleteAccountUseCase deletion;

    public AccountController(AccountUseCase account, AccountSecurityUseCase security, DeleteAccountUseCase deletion) {
        this.account = account;
        this.security = security;
        this.deletion = deletion;
    }

    /** BR-33: không huỷ được; client xoá dữ liệu cục bộ và về màn đăng nhập. */
    @DeleteMapping
    @ResponseStatus(HttpStatus.ACCEPTED)
    public DeletionResponse delete(@CurrentUserId UUID userId, @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody DeleteAccountRequest request) {
        return new DeletionResponse(deletion.requestDeletion(userId, request.reauthToken(), jwt.getTokenValue()));
    }

    public record DeleteAccountRequest(@Size(max = 128) String reauthToken) {

        @Override
        public String toString() {
            return "DeleteAccountRequest[***]";
        }
    }

    public record DeletionResponse(Instant deletionScheduledAt) {
    }

    @GetMapping
    public AccountView get(@CurrentUserId UUID userId) {
        return account.account(userId);
    }

    /** API-68. */
    @GetMapping("/profile-rules")
    public ProfileRules profileRules(@CurrentUserId UUID userId) {
        return account.profileRules(userId);
    }

    @PatchMapping
    public AccountView update(@CurrentUserId UUID userId, @Valid @RequestBody UpdateAccountRequest request) {
        return account.updateProfile(userId, request.fullName(), request.username());
    }

    @PostMapping(path = "/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public AccountView uploadAvatar(@CurrentUserId UUID userId, @RequestParam("file") MultipartFile file)
            throws IOException {
        return account.uploadAvatar(userId, file.getBytes());
    }

    @PostMapping("/change-email")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void changeEmail(@CurrentUserId UUID userId, @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody ChangeEmailRequest request) {
        security.requestEmailChange(userId, request.newEmail(), request.reauthToken(), jwt.getTokenValue());
    }

    @PostMapping("/change-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(@CurrentUserId UUID userId, @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody ChangePasswordRequest request) {
        security.changePassword(userId, request.reauthToken(), request.newPassword(), request.confirmPassword(),
                jwt.getTokenValue());
    }

    public record ChangeEmailRequest(@NotBlank @Email @Size(max = 150) String newEmail,
            @Size(max = 128) String reauthToken) {

        @Override
        public String toString() {
            return "ChangeEmailRequest[***]";
        }
    }

    public record ChangePasswordRequest(@Size(max = 128) String reauthToken,
            @NotBlank @Size(max = 72) String newPassword, @NotBlank String confirmPassword) {

        @Override
        public String toString() {
            return "ChangePasswordRequest[***]";
        }
    }

    public record UpdateAccountRequest(@Size(max = 100) String fullName, @Size(max = 30) String username) {

        @Override
        public String toString() {
            return "UpdateAccountRequest[***]";
        }
    }
}
