package com.pela.sync.application.port.in;

/** DI-4: xoá bản thua đã quá hạn giữ ({@code sync.conflict_retention_days}). */
public interface PurgeSyncConflictsUseCase {

    int purgeExpired();
}
