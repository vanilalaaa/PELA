package com.pela.admin.application.port.in;

import com.pela.admin.domain.WritingImportItem;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * UC-19 nhập đề Writing từ tệp (import_job.kind = writing_file, API-34, API-35):
 * <ol>
 * <li>Admin tải tệp lên signed URL (POST /admin/uploads, purpose writing_file).</li>
 * <li>Admin tạo job; server kiểm loại tệp theo magic bytes và dung lượng.</li>
 * <li>Job nền trích đề bằng AI (ContentExtractionPort), kiểm luật, tính embedding và cảnh báo đề trùng.</li>
 * <li>Job sang preview_ready; Admin sửa thẻ và lưu. Đề lưu kèm embedding (BR-14).</li>
 * </ol>
 * Lỗi AI → failed, Admin bấm "Xử lý lại". Hết hạn mức AI theo ngày → job chờ tới ngày sau.
 */
public interface WritingImportJobUseCase {

    String KIND = "writing_file";

    /**
     * @param error  mã lỗi cả tệp (failed: EXTRACTION_FAILED, EXTRACTION_BLOCKED, UNSUPPORTED_FILE_TYPE; queued chờ
     *               hạn mức: AI_QUOTA_EXHAUSTED, AI_RATE_LIMITED)
     * @param edited cùng thứ tự với {@code items}
     */
    record WritingJobView(UUID jobId, String kind, String status, int attempts, String error, Instant createdAt,
            Instant finishedAt, String fileName, List<WritingImportItem> items, List<Boolean> edited,
            List<WritingImportItem.Issue> warnings, List<UUID> savedItemIds) {
    }

    record SaveResult(UUID jobId, List<UUID> itemIds) {
    }

    /** {@code objectPath} do POST /admin/uploads cấp cho chính Admin này. */
    WritingJobView create(UUID adminId, String objectPath, String fileName);

    /** Job không phải writing_file → 404 IMPORT_NOT_FOUND. */
    WritingJobView get(UUID jobId);

    boolean isWritingJob(UUID jobId);

    void process(UUID jobId);

    int processQueued(int limit);

    /** Thay toàn bộ thẻ; thẻ đổi chữ thì bỏ cảnh báo trùng cũ (kiểm lại bằng {@link #recheck}). */
    WritingJobView updatePreview(UUID adminId, UUID jobId, List<WritingImportItem> items);

    /** "Xử lý lại" một thẻ: tính lại embedding và cảnh báo đề trùng. */
    WritingJobView recheck(UUID adminId, UUID jobId, int itemIndex);

    /** Lưu mọi thẻ khi không còn lỗi; embedding lỗi → 503 EMBEDDING_UNAVAILABLE, job vẫn preview_ready. */
    SaveResult save(UUID adminId, UUID jobId);
}
