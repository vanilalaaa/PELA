package com.pela.identity.application.usecase;

import com.pela.identity.application.port.out.SupabaseAuthException;
import com.pela.identity.application.port.out.SupabaseAuthPort;
import com.pela.identity.application.port.out.SupabaseAuthPort.LogoutScope;
import com.pela.identity.application.port.out.SupabaseSession;
import com.pela.identity.application.port.out.UserAccountPort;
import com.pela.identity.domain.LockoutPolicy;
import com.pela.identity.domain.LoginState;
import com.pela.identity.domain.UserAccount;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * Nhập lại mật khẩu trước thao tác nhạy cảm (Profile.Edit.Password, Account.Delete.Request). Kiểm tra bằng phiên
 * Supabase mới; sai mật khẩu được đếm chung bộ đếm khoá đăng nhập (SEC-5) để không dò mật khẩu qua đường này.
 */
@Component
class Reauthentication {

    private final SupabaseAuthPort auth;
    private final UserAccountPort accounts;
    private final SettingsPort settings;
    private final ClockPort clock;

    Reauthentication(SupabaseAuthPort auth, UserAccountPort accounts, SettingsPort settings, ClockPort clock) {
        this.auth = auth;
        this.accounts = accounts;
        this.settings = settings;
        this.clock = clock;
    }

    /** Trả phiên mới (người gọi phải {@link #release} sau khi dùng). {@code field}: tên trường mật khẩu trong request. */
    SupabaseSession verify(UserAccount account, String password, String field) {
        Instant now = clock.now();
        if (account.loginState().isLockedAt(now)) {
            throw AuthErrors.accountLocked(account.loginState().lockedUntil());
        }
        SupabaseSession session;
        try {
            session = auth.signInWithPassword(account.email(), password);
        } catch (SupabaseAuthException ex) {
            if (ex.reason() == SupabaseAuthException.Reason.INVALID_CREDENTIALS) {
                LockoutPolicy policy = AuthService.lockoutPolicy(settings);
                LoginState state = accounts.updateLoginState(account.userId(), s -> policy.onFailure(s, now));
                if (state.isLockedAt(now)) {
                    throw AuthErrors.accountLocked(state.lockedUntil());
                }
                throw new ValidationFailedException("INVALID_CURRENT_PASSWORD", "Password is incorrect",
                        List.of(Map.of("field", field, "message", "is incorrect")));
            }
            throw AuthErrors.fromSupabase(ex);
        }
        accounts.updateLoginState(account.userId(), s -> LoginState.CLEAN);
        return session;
    }

    void release(SupabaseSession session, LogoutScope scope) {
        try {
            auth.logout(session.accessToken(), scope);
        } catch (SupabaseAuthException ignored) {
            // Phiên tạm tự hết hạn; không chặn kết quả thao tác chính
        }
    }
}
