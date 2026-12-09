package com.pela.identity.application.usecase;

import com.pela.identity.application.port.in.AccountSecurityUseCase;
import com.pela.identity.application.port.out.SupabaseAuthException;
import com.pela.identity.application.port.out.SupabaseAuthPort;
import com.pela.identity.application.port.out.SupabaseAuthPort.LogoutScope;
import com.pela.identity.application.port.out.SupabaseSession;
import com.pela.identity.application.port.out.UserAccountPort;
import com.pela.identity.domain.PasswordPolicy;
import com.pela.identity.domain.UserAccount;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** UC-04: đổi email, đổi mật khẩu (cần nhập lại mật khẩu hiện tại). */
@Service
public class AccountSecurityService implements AccountSecurityUseCase {

    private final SupabaseAuthPort auth;
    private final UserAccountPort accounts;
    private final Reauthentication reauth;

    AccountSecurityService(SupabaseAuthPort auth, UserAccountPort accounts, Reauthentication reauth) {
        this.auth = auth;
        this.accounts = accounts;
        this.reauth = reauth;
    }

    @Override
    public void requestEmailChange(UUID userId, String rawEmail, String currentPassword) {
        UserAccount account = load(userId);
        String email = AuthService.normalize(rawEmail);
        if (email.equals(account.email())) {
            throw new ValidationFailedException("SAME_EMAIL", "New email must be different from the current one",
                    List.of(Map.of("field", "newEmail", "message", "must differ from current email")));
        }
        // BR-1: email là duy nhất
        if (accounts.findByEmail(email).isPresent()) {
            throw AuthErrors.emailAlreadyRegistered();
        }
        SupabaseSession session = reauth.verify(account, currentPassword, "currentPassword");
        try {
            auth.updateEmail(session.accessToken(), email);
        } catch (SupabaseAuthException ex) {
            throw AuthErrors.fromSupabase(ex);
        } finally {
            reauth.release(session, LogoutScope.LOCAL);
        }
    }

    @Override
    public void changePassword(UUID userId, String currentPassword, String newPassword, String passwordConfirmation) {
        List<String> violations = PasswordPolicy.violations(newPassword);
        if (!violations.isEmpty()) {
            throw AuthErrors.invalidPassword("newPassword", violations);
        }
        if (!Objects.equals(newPassword, passwordConfirmation)) {
            throw AuthErrors.passwordMismatch();
        }
        UserAccount account = load(userId);
        SupabaseSession session = reauth.verify(account, currentPassword, "currentPassword");
        try {
            auth.updatePassword(session.accessToken(), newPassword);
        } catch (SupabaseAuthException ex) {
            throw AuthErrors.fromSupabase(ex);
        } finally {
            reauth.release(session, LogoutScope.LOCAL);
        }
    }

    private UserAccount load(UUID userId) {
        return accounts.findById(userId).orElseThrow(() -> new NotFoundException("Account not found"));
    }
}
