package com.pela.identity.adapter.in.web;

import com.pela.identity.application.port.in.ReauthUseCase;
import com.pela.identity.application.port.in.ReauthUseCase.ReauthToken;
import com.pela.shared.adapter.in.web.CurrentUserId;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** ADR 0013: xác thực lại trước thao tác nhạy cảm của tài khoản. */
@RestController
@RequestMapping("/v1/me/reauth")
public class ReauthController {

    private final ReauthUseCase reauth;

    public ReauthController(ReauthUseCase reauth) {
        this.reauth = reauth;
    }

    @PostMapping
    public ReauthToken reauthenticate(@CurrentUserId UUID userId, @Valid @RequestBody ReauthRequest request) {
        return reauth.reauthenticate(userId, request.purpose(), request.password(), request.otp());
    }

    @PostMapping("/otp")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public OtpResponse requestOtp(@CurrentUserId UUID userId, @Valid @RequestBody OtpRequest request) {
        return new OtpResponse(reauth.requestOtp(userId, request.purpose()));
    }

    public record ReauthRequest(@NotBlank String purpose, @Size(max = 72) String password,
            @Pattern(regexp = "^[0-9]{6}$") String otp) {

        @Override
        public String toString() {
            return "ReauthRequest[purpose=" + purpose + ", ***]";
        }
    }

    public record OtpRequest(@NotBlank String purpose) {
    }

    public record OtpResponse(Instant expiresAt) {
    }
}
