package com.pela.admin.application.port.out;

import com.pela.admin.domain.WritingImportItem;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * import_job kind = writing_file. preview = {items, originals, embeddings, savedItemIds}; warnings = issues. Embedding
 * tính lúc kiểm trùng được giữ để Lưu không phải gọi AI lại khi chữ của đề không đổi (BR-14).
 */
public interface WritingImportJobPort {

    /** Embedding của một đề trong preview; {@code text} là chữ lúc tính, khác chữ hiện tại thì phải tính lại. */
    record StoredEmbedding(String text, float[] vector, String model) {
    }

    /**
     * @param originals kết quả trích gốc, để tính cờ {@code edited}
     * @param embeddings cùng thứ tự với {@code items}; phần tử null = chưa có
     */
    record WritingPreview(List<WritingImportItem> items, List<WritingImportItem> originals,
            List<StoredEmbedding> embeddings, List<WritingImportItem.Issue> issues, List<UUID> savedItemIds) {
    }

    /** Bản xem trước kèm dấu phiên bản: nội dung đổi thì {@code version} đổi. */
    record Snapshot(WritingPreview preview, String version) {
    }

    Optional<Snapshot> snapshot(UUID jobId);

    /**
     * Như {@link #snapshot} nhưng khoá dòng job tới hết transaction (sửa, kiểm lại và lưu không chạy chồng nhau). Rỗng
     * khi job không ở preview_ready.
     */
    Optional<Snapshot> lockPreviewReady(UUID jobId);

    /** processing → preview_ready. */
    void previewReady(UUID jobId, WritingPreview preview, Instant at);

    /** processing → failed, {@code error} là mã lỗi (EXTRACTION_FAILED, UNSUPPORTED_FILE_TYPE…). */
    void failed(UUID jobId, String error, List<WritingImportItem.Issue> issues, Instant at);

    /** processing → queued, chưa xử lý trước {@code retryAt} (hết hạn mức AI); {@code error} giữ lý do để Admin thấy. */
    void defer(UUID jobId, String error, Instant retryAt);

    /** Chỉ khi job đang preview_ready. */
    boolean replace(UUID jobId, WritingPreview preview);

    /** preview_ready → saved. */
    boolean markSaved(UUID jobId, WritingPreview preview, Instant at);
}
