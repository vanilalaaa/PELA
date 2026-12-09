package com.pela.identity.application.port.in;

import java.util.UUID;

/** UC-04: đổi email và mật khẩu sau khi nhập lại mật khẩu hiện tại (Profile.Edit.Email, Profile.Edit.Password). */
public interface AccountSecurityUseCase {

    /** Email mới chỉ có hiệu lực sau khi người dùng bấm liên kết xác minh gửi tới email đó. */
    void requestEmailChange(UUID userId, String newEmail, String currentPassword);

    void changePassword(UUID userId, String currentPassword, String newPassword, String passwordConfirmation);
}
