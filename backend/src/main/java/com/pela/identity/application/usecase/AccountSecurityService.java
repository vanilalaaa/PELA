package com.pela.identity.application.usecase;

import com.pela.identity.application.port.in.AccountSecurityUseCase;
import com.pela.identity.application.port.out.SupabaseAuthException;
import com.pela.identity.application.port.out.SupabaseAuthPort;
import com.pela.identity.application.port.out.UserAccountPort;
import com.pela.identity.domain.PasswordPolicy;
import com.pela.identity.domain.ReauthPurpose;
import com.pela.identity.domain.UserAccount;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * UC-04: đổi email, đổi mật khẩu bằng reauthToken (ADR 0013). Dữ liệu được kiểm trước khi tiêu thụ token để người
 * dùng sửa và gửi lại được. Tài khoản chỉ Google → 409 PASSWORD_NOT_SET (R1.0).
 */
@Service
public class AccountSecurityService implements AccountSecurityUseCase {

    private final SupabaseAuthPort auth;
    private final UserAccountPort accounts;
    private final ReauthGate gate;

    AccountSecurityService(SupabaseAuthPort auth, UserAccountPort accounts, ReauthGate gate) {
        this.auth = auth;
        this.accounts = accounts;
        this.gate = gate;
    }

    @Override
    public void requestEmailChange(UUID userId, String rawEmail, String reauthToken, String accessToken) {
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
        gate.requirePassword(userId);
        gate.consume(userId, ReauthPurpose.CHANGE_EMAIL, reauthToken);
        try {
            auth.updateEmail(accessToken, email);
        } catch (SupabaseAuthException ex) {
            throw AuthErrors.fromSupabase(ex);
        }
    }

    @Override
    public void changePassword(UUID userId, String reauthToken, String newPassword, String passwordConfirmation,
            String accessToken) {
        List<String> violations = PasswordPolicy.violations(newPassword);
        if (!violations.isEmpty()) {
            throw AuthErrors.invalidPassword("newPassword", violations);
        }
        if (!Objects.equals(newPassword, passwordConfirmation)) {
            throw AuthErrors.passwordMismatch();
        }
        load(userId);
        gate.requirePassword(userId);
        gate.consume(userId, ReauthPurpose.CHANGE_PASSWORD, reauthToken);
        try {
            auth.updatePassword(accessToken, newPassword);
        } catch (SupabaseAuthException ex) {
            throw AuthErrors.fromSupabase(ex);
        }
    }

    private UserAccount load(UUID userId) {
        return accounts.findById(userId).orElseThrow(() -> new NotFoundException("Account not found"));
    }
}
