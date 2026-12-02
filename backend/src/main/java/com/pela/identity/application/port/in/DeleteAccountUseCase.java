package com.pela.identity.application.port.in;

import java.time.Instant;
import java.util.UUID;

/** UC-04 Account.Delete (BR-33, DI-3): learner tự yêu cầu xoá tài khoản; không huỷ được. */
public interface DeleteAccountUseCase {

    /** Trả thời điểm sẽ xoá hẳn (deletion_requested_at + account.deletion_grace_days). */
    Instant requestDeletion(UUID userId, String password);
}
