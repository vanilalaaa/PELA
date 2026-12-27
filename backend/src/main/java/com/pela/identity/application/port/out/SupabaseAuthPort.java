package com.pela.identity.application.port.out;

import java.util.UUID;

/**
 * Supabase Auth (GoTrue, {@code {SUPABASE_URL}/auth/v1}). Mọi lỗi được ném dưới dạng
 * {@link SupabaseAuthException} với {@link SupabaseAuthException.Reason}; không bao giờ chứa email,
 * mật khẩu hay token trong message.
 */
public interface SupabaseAuthPort {

    /** Tạo tài khoản; Supabase gửi email xác minh (Auth.Register.Verify). Trả id của auth.users. */
    UUID signUp(String email, String password, String fullName);

    SupabaseSession signInWithPassword(String email, String password);

    /** Gửi lại email xác minh đăng ký (type = signup, UC-01). */
    void resendSignupVerification(String email);

    /**
     * Đăng nhập bằng ID token của nhà cung cấp OAuth (grant_type = id_token, UC-01 "Đăng nhập Google").
     * Supabase tạo auth.users nếu chưa có; {@code nonce} null nếu client không dùng nonce.
     */
    SupabaseSession signInWithIdToken(String provider, String idToken, String nonce);

    /** Yêu cầu đổi email; Supabase gửi liên kết xác minh tới email mới (Profile.Edit.Email). */
    void updateEmail(String accessToken, String newEmail);

    SupabaseSession refresh(String refreshToken);

    void logout(String accessToken, LogoutScope scope);

    /**
     * Lấy mã khôi phục mới (Auth.Recover.Request), Supabase không gửi email; mã cũ hết dùng được. Email không có tài khoản
     * ném {@link SupabaseAuthException} với {@code USER_NOT_FOUND}. Không ghi log giá trị trả về.
     */
    String issueRecoveryCode(String email);

    /** Xác minh mã khôi phục (type = recovery); trả phiên tạm để đặt mật khẩu mới. */
    SupabaseSession verifyRecoveryOtp(String email, String code);

    void updatePassword(String accessToken, String newPassword);

    /** Xoá hẳn auth.users (Admin API, dùng service role key). */
    void deleteUser(UUID userId);

    /**
     * Admin API: cấm đăng nhập và làm mới phiên trong {@code banDuration} (vd "72h", "876000h"); "none" = gỡ cấm.
     * Dùng khi Admin khoá/xoá tài khoản để mọi thiết bị mất phiên (UC-16, BR-33).
     */
    void setBan(UUID userId, String banDuration);

    enum LogoutScope {
        /** Chỉ phiên hiện tại. */
        LOCAL,
        /** Mọi thiết bị (Auth.Logout.MultiDevice). */
        GLOBAL,
        /** Mọi phiên trừ phiên hiện tại. */
        OTHERS
    }
}
