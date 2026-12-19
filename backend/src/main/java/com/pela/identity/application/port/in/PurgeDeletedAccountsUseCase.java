package com.pela.identity.application.port.in;

/** DI-3: xoá hẳn tài khoản đã chờ xoá quá account.deletion_grace_days ngày. */
public interface PurgeDeletedAccountsUseCase {

    /** Trả số tài khoản đã xoá trong lần chạy. */
    int purgeDue();
}
