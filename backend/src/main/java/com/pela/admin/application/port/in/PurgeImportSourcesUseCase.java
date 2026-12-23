package com.pela.admin.application.port.in;

/**
 * DI-9: dọn tệp của job nhập đã kết thúc. Mỗi lần gọi duyệt hết các job đến hạn theo từng lô {@code batchSize}; job nào
 * Storage lỗi thì bỏ qua, lần chạy sau thử lại.
 */
public interface PurgeImportSourcesUseCase {

    /** Tệp nguồn quá {@code import.source_retention_days} ngày. Trả số job đã dọn trong lần chạy này. */
    int purgeExpired(int batchSize);

    /**
     * WAV nháp của job đã lưu hoặc huỷ: xoá lại những gì lần xoá ngay lúc lưu/huỷ bỏ sót (Storage lỗi, hoặc audio sinh
     * xong sau khi huỷ). Trả số job đã dọn trong lần chạy này.
     */
    int purgeDraftAudio(int batchSize);
}
