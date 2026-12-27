package com.pela.admin.application.port.out;

import com.pela.admin.application.port.in.ImportJobAdminUseCase.JobSummary;
import com.pela.listening.application.port.in.ListeningDrafts.ClipDraft;
import com.pela.listening.application.port.in.ListeningDrafts.Issue;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Bảng import_job. Preview + warnings lưu ở cột jsonb; Admin sửa trực tiếp trên preview (BR-34). */
public interface ImportJobPort {

    record SourceFile(String path, int bytes, String filename) {
    }

    /** Audio đã sinh cho một bài của preview (WAV tạm ở bucket imports). */
    record ClipAudio(String path, String fingerprint, int durationSec, String ttsModel, String format) {
    }

    record StoredClip(ClipDraft clip, ClipAudio audio, UUID savedClipId) {
    }

    record StoredJob(UUID jobId, String kind, String status, SourceFile file, int attempts, String error,
            UUID createdBy, Instant createdAt, Instant finishedAt, List<StoredClip> clips, List<Issue> warnings) {
    }

    void insert(UUID jobId, String kind, SourceFile file, UUID createdBy, Instant createdAt);

    Optional<StoredJob> find(UUID jobId);

    /** {@code kind} null / {@code statuses} rỗng = không lọc. {@code sortField}: createdAt | finishedAt. */
    List<JobSummary> page(String kind, List<String> statuses, String sortField, boolean ascending, int offset,
            int limit);

    long count(String kind, List<String> statuses);

    /** queued → processing; false nếu job không còn queued (đã có worker khác nhận). */
    boolean claim(UUID jobId);

    List<UUID> queued(String kind, int limit);

    void previewReady(UUID jobId, List<StoredClip> clips, List<Issue> warnings, Instant at);

    void failed(UUID jobId, String error, List<Issue> warnings, Instant at);

    /** Thay danh sách bài + warnings; chỉ khi job đang preview_ready. */
    boolean replacePreview(UUID jobId, List<StoredClip> clips, List<Issue> warnings);

    /** Gắn audio cho bài thứ {@code clipIndex} và attempts + 1; trả attempts mới, rỗng nếu job không preview_ready. */
    Optional<Integer> setClipAudio(UUID jobId, int clipIndex, ClipAudio audio);

    /** failed | preview_ready → queued: xoá preview/warnings/lỗi, attempts + 1; false nếu trạng thái khác. */
    boolean requeue(UUID jobId);

    /** queued | processing | transcript_ready | preview_ready | failed → cancelled; false nếu trạng thái khác. */
    boolean cancel(UUID jobId, Instant at);

    /**
     * Job đã kết thúc (saved | failed | cancelled) trước {@code finishedBefore} mà tệp nguồn chưa bị xoá (DI-9), cũ nhất trước,
     * bắt đầu sau {@code afterJobId} (null = từ đầu).
     */
    List<StoredJob> sourcesToPurge(Instant finishedBefore, UUID afterJobId, int limit);

    /** Đánh dấu TRƯỚC khi xoá tệp để "Xử lý lại" không chen vào giữa; false = job vừa được xử lý lại, không xoá. */
    boolean markSourceDeleted(UUID jobId, Instant at);

    /** Xoá tệp không thành: bỏ đánh dấu để lần dọn sau thử lại. */
    void unmarkSourceDeleted(UUID jobId);

    boolean isSourceDeleted(UUID jobId);

    /**
     * Job Listening đã lưu hoặc huỷ trước {@code finishedBefore} mà chưa xác nhận hết WAV nháp (DI-9), cũ nhất trước, bắt
     * đầu sau {@code afterJobId} (null = từ đầu).
     */
    List<UUID> draftAudioToPurge(Instant finishedBefore, UUID afterJobId, int limit);

    void markDraftAudioDeleted(UUID jobId, Instant at);

    /**
     * Job Listening đang preview_ready, khoá dòng tới hết transaction (sửa và lưu bản xem trước không chạy chồng nhau). Rỗng
     * khi job không ở preview_ready.
     */
    Optional<StoredJob> lockPreviewReady(UUID jobId);

    /** Tên tệp nguồn theo job; job không còn hoặc không có tên thì không có khoá. */
    java.util.Map<UUID, String> fileNames(java.util.Collection<UUID> jobIds);

    /** preview_ready → saved, ghi clip_id đã tạo; false nếu job không còn preview_ready. */
    boolean markSaved(UUID jobId, List<StoredClip> clips, Instant at);
}
