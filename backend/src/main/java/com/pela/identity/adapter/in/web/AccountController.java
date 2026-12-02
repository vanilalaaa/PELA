package com.pela.identity.adapter.in.web;

import com.pela.identity.application.port.in.AccountUseCase;
import com.pela.identity.application.port.in.AccountUseCase.AccountView;
import com.pela.shared.adapter.in.web.CurrentUserId;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** UC-04: tài khoản của chính người gọi (userId lấy từ JWT, SEC-4). */
@RestController
@RequestMapping("/v1/account")
public class AccountController {

    private final AccountUseCase account;

    public AccountController(AccountUseCase account) {
        this.account = account;
    }

    @GetMapping
    public AccountView get(@CurrentUserId UUID userId) {
        return account.account(userId);
    }

    @PatchMapping
    public AccountView update(@CurrentUserId UUID userId, @Valid @RequestBody UpdateAccountRequest request) {
        return account.updateProfile(userId, request.fullName(), request.username());
    }

    public record UpdateAccountRequest(@Size(max = 100) String fullName, @Size(max = 30) String username) {

        @Override
        public String toString() {
            return "UpdateAccountRequest[***]";
        }
    }
}
