package com.pela.sync.application.port.in;

/** DI-2: xoá nhật ký đồng bộ và dấu xoá đã quá hạn giữ. */
public interface PurgeSyncLogUseCase {

    int purgeExpired();
}
