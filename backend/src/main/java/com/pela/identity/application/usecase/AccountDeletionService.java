package com.pela.identity.application.usecase;

import com.pela.identity.application.port.in.AccountStatusGuardUseCase;
import com.pela.identity.application.port.in.DeleteAccountUseCase;
import com.pela.identity.application.port.in.PurgeDeletedAccountsUseCase;
import com.pela.identity.application.port.out.AccountProfilePort;
import com.pela.identity.application.port.out.AccountProfilePort.DeletionDue;
import com.pela.identity.application.port.out.SupabaseAuthException;
import com.pela.identity.application.port.out.SupabaseAuthPort;
import com.pela.identity.application.port.out.SupabaseAuthPort.LogoutScope;
import com.pela.identity.application.port.out.UserAccountPort;
import com.pela.identity.domain.ReauthPurpose;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.StoragePort;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * BR-33: xác nhận bằng reauthToken (ADR 0013) → pending_deletion + deletion_requested_at, đăng xuất mọi thiết bị (logout scope
 * GLOBAL thu hồi refresh token ở Supabase); bộ lọc trạng thái chặn mọi request sau đó và ẩn tài khoản khỏi
 * learner khác. DI-3: job xoá hẳn auth.users (dữ liệu PELA xoá theo cascade) sau account.deletion_grace_days ngày.
 */
@Service
public class AccountDeletionService implements DeleteAccountUseCase, PurgeDeletedAccountsUseCase {

    private static final Logger log = LoggerFactory.getLogger(AccountDeletionService.class);
    static final int PURGE_BATCH = 100;

    private final UserAccountPort accounts;
    private final AccountProfilePort profiles;
    private final SupabaseAuthPort auth;
    private final StoragePort storage;
    private final ReauthGate gate;
    private final SettingsPort settings;
    private final ClockPort clock;
    private final AccountStatusGuardUseCase guard;

    AccountDeletionService(UserAccountPort accounts, AccountProfilePort profiles, SupabaseAuthPort auth,
            StoragePort storage, ReauthGate gate, SettingsPort settings, ClockPort clock,
            AccountStatusGuardUseCase guard) {
        this.guard = guard;
        this.accounts = accounts;
        this.profiles = profiles;
        this.auth = auth;
        this.storage = storage;
        this.gate = gate;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public Instant requestDeletion(UUID userId, String reauthToken, String accessToken) {
        accounts.findById(userId).orElseThrow(() -> new NotFoundException("Account not found"));
        gate.consume(userId, ReauthPurpose.DELETE_ACCOUNT, reauthToken);
        Instant now = clock.now();
        if (!profiles.markPendingDeletion(userId, now)) {
            throw new ConflictException("ACCOUNT_NOT_DELETABLE", "Account cannot be deleted in its current state", null);
        }
        guard.invalidate(userId);
        // Đăng xuất mọi thiết bị bằng token của người gọi; lỗi ở đây không hoàn tác yêu cầu xoá vì bộ lọc
        // trạng thái đã chặn mọi request của tài khoản
        try {
            auth.logout(accessToken, LogoutScope.GLOBAL);
        } catch (SupabaseAuthException ex) {
            log.warn("Global logout after deletion request failed: reason={}", ex.reason());
        }
        return now.plus(Duration.ofDays(graceDays()));
    }

    @Override
    public int purgeDue() {
        Instant cutoff = clock.now().minus(Duration.ofDays(graceDays()));
        int purged = 0;
        while (true) {
            List<DeletionDue> due = profiles.findDeletionDue(cutoff, PURGE_BATCH);
            int purgedInBatch = 0;
            for (DeletionDue account : due) {
                if (purge(account)) {
                    purgedInBatch++;
                }
            }
            purged += purgedInBatch;
            // Dừng khi hết việc, hoặc cả lô đều lỗi (Supabase không dùng được) để không lặp vô hạn
            if (due.size() < PURGE_BATCH || purgedInBatch == 0) {
                return purged;
            }
        }
    }

    private boolean purge(DeletionDue account) {
        if (account.avatarPath() != null && !AvatarLinks.isExternal(account.avatarPath())) {
            try {
                storage.delete(StoragePort.AVATARS_BUCKET, account.avatarPath());
            } catch (StoragePort.StorageException ex) {
                log.warn("Avatar cleanup failed for a purged account");
            }
        }
        try {
            auth.deleteUser(account.userId());
        } catch (SupabaseAuthException ex) {
            if (ex.reason() != SupabaseAuthException.Reason.USER_NOT_FOUND) {
                log.warn("Account purge failed: userId={}, reason={}", account.userId(), ex.reason());
                return false;
            }
        }
        // auth.users bị xoá thì users đã đi theo cascade; câu lệnh này chỉ dọn trường hợp auth.users không còn
        profiles.deleteProfile(account.userId());
        return true;
    }

    private int graceDays() {
        return settings.requiredInt(AccountStanding.DELETION_GRACE_SETTING);
    }
}
