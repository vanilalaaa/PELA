package com.pela.admin.application.port.in;

import java.time.Instant;
import java.util.UUID;

/**
 * UC-18, UC-19: thao tác chung trên import_job mọi loại. Xử lý lại = đưa job failed / preview_ready về queued (bỏ bản
 * xem trước đã sửa) và xử lý lại từ file gốc; xử lý lại một bài nghe dùng /imports/{jobId}/clips/{i}/tts. Ghi nhật ký
 * (BR-35).
 */
public interface ImportJobAdminUseCase {

    record JobStatus(UUID jobId, String kind, String status, int attempts, Instant finishedAt) {
    }

    JobStatus reprocess(UUID adminId, UUID jobId);

    JobStatus cancel(UUID adminId, UUID jobId);
}
