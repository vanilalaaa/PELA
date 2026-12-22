package com.pela.admin.application.port.in;

/** DI-9: xoá tệp nguồn của job nhập đã kết thúc quá {@code import.source_retention_days} ngày. */
public interface PurgeImportSourcesUseCase {

    /** Trả số job đã dọn trong lần chạy này. */
    int purgeExpired(int batchSize);
}
