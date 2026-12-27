package com.pela.admin.application.usecase;

import com.pela.shared.application.port.out.StoragePort;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * DI-9: audio nháp (WAV TTS ở {@code imports/jobs/{jobId}/}) bị xoá khi job nhập được lưu, huỷ hoặc xử lý lại; tệp nguồn
 * giữ {@code import.source_retention_days} ngày rồi job dọn. Lỗi Storage chỉ ghi log: dọn là việc phụ, không làm hỏng
 * thao tác chính, job dọn sẽ thử lại.
 */
@Component
public class ImportFileCleaner {

    private static final Logger log = LoggerFactory.getLogger(ImportFileCleaner.class);

    private final StoragePort storage;

    public ImportFileCleaner(StoragePort storage) {
        this.storage = storage;
    }

    /** Xoá mọi WAV nháp của job (cả bản cũ đã bị sinh lại); false nếu Storage lỗi nên có thể còn sót. */
    public boolean deleteDraftAudio(UUID jobId) {
        int deleted = 0;
        try {
            for (String path : storage.list(StoragePort.IMPORTS_BUCKET, "jobs/" + jobId)) {
                if (path.endsWith(".wav")) {
                    storage.delete(StoragePort.IMPORTS_BUCKET, path);
                    deleted++;
                }
            }
            return true;
        } catch (RuntimeException e) {
            log.warn("Could not delete draft audio: job={}, deleted={}, {}", jobId, deleted, e.getClass().getSimpleName());
            return false;
        }
    }

    /** Xoá tệp nguồn; false nếu Storage lỗi (để job thử lại lần sau). */
    public boolean deleteSource(String path) {
        try {
            storage.delete(StoragePort.IMPORTS_BUCKET, path);
            return true;
        } catch (RuntimeException e) {
            log.warn("Could not delete import source file: {}", e.getClass().getSimpleName());
            return false;
        }
    }
}
