package com.pela.admin.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * UC-18, UC-19: thao tác chung trên import_job mọi loại. Xử lý lại = đưa job failed / preview_ready về queued (bỏ bản
 * xem trước đã sửa) và xử lý lại từ file gốc; xử lý lại một bài nghe dùng /imports/{jobId}/clips/{i}/tts. Ghi nhật ký
 * (BR-35).
 */
public interface ImportJobAdminUseCase {

    record JobStatus(UUID jobId, String kind, String status, int attempts, Instant finishedAt) {
    }

    Set<String> KINDS = Set.of("listening_csv", "writing_file", "roadmap_csv");
    Set<String> STATUSES = Set.of("queued", "processing", "preview_ready", "saved", "failed", "cancelled");

    /**
     * @param statuses rỗng = mọi trạng thái
     * @param sort     {@code createdAt|finishedAt:asc|desc}; null = mới tạo trước
     */
    record JobQuery(String kind, List<String> statuses, String sort, int page, int limit) {
    }

    /** @param itemCount số bài nghe / đề / topic trong bản xem trước; 0 khi chưa có bản xem trước */
    record JobSummary(UUID jobId, String kind, String status, int attempts, String error, String fileName,
            int itemCount, Instant createdAt, Instant finishedAt) {
    }

    record JobPage(List<JobSummary> items, int page, int limit, long total) {
    }

    /** UC-19 bước 0 (Admin.QuestionBank.Background): job nhập của mọi Admin. */
    JobPage list(JobQuery query);

    JobStatus reprocess(UUID adminId, UUID jobId);

    JobStatus cancel(UUID adminId, UUID jobId);
}
