package com.pela.identity.application.port.in;

import java.time.Instant;
import java.util.UUID;

/** UC-04 Account.Delete (BR-33, DI-3, ADR 0013): learner tự yêu cầu xoá tài khoản; không huỷ được. */
public interface DeleteAccountUseCase {

    /**
     * Cần reauthToken purpose delete_account. {@code accessToken}: token của người gọi, dùng để đăng xuất mọi thiết
     * bị. Trả thời điểm sẽ xoá hẳn (deletion_requested_at + account.deletion_grace_days).
     */
    Instant requestDeletion(UUID userId, String reauthToken, String accessToken);
}
