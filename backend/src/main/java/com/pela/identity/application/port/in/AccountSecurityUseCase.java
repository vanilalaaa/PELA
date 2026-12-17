package com.pela.identity.application.port.in;

import java.util.UUID;

/**
 * UC-04: đổi email và mật khẩu sau khi xác thực lại (Profile.Edit.Email, Profile.Edit.Password, ADR 0013).
 * {@code accessToken}: access token Supabase của chính người gọi (header Authorization).
 */
public interface AccountSecurityUseCase {

    /** Email mới chỉ có hiệu lực sau khi người dùng bấm liên kết xác minh gửi tới email đó. */
    void requestEmailChange(UUID userId, String newEmail, String reauthToken, String accessToken);

    void changePassword(UUID userId, String reauthToken, String newPassword, String passwordConfirmation,
            String accessToken);
}
