package com.pela.listening.application.port.in;

import com.pela.listening.application.port.in.ListeningDrafts.LineDraft;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * UC-19: Admin xem, sửa, retire bài nghe đã lưu. Sửa lời thoại hoặc giọng thì phải sinh lại audio và nghe thử trước
 * (BR-37); Retire chỉ ẩn khỏi learner, không xoá lịch sử (BR-34). Mọi thay đổi ghi nhật ký (BR-35).
 */
public interface ListeningClipAdminUseCase {

    record QuestionDetail(UUID questionId, String type, String text, List<String> options, String answer,
            String explanation, Integer evidenceLine, String status) {
    }

    /** @param version phiên bản nội dung, gửi lại ở {@code UpdateCommand.baseVersion} khi sửa (API-93) */
    record ClipDetail(UUID clipId, String title, String topic, String cefrLevel, int orderIndex, String status,
            Integer durationSec, String ttsModel, Map<String, String> voices, List<LineDraft> lines,
            List<QuestionDetail> questions, String audioUrl, String audioFingerprint, Instant retiredAt,
            String version) {
    }

    /** Audio nghe thử cho lời thoại + giọng mới; {@code audioToken} dùng khi gửi bản sửa. */
    record AudioPreview(String audioToken, String fingerprint, String audioUrl, int durationSec) {
    }

    /** @param cefrLevel cấp mới khi Admin đang đổi cấp (cách đọc theo cấp, AS-16); null = cấp hiện tại */
    record AudioRequest(Map<String, String> voices, List<LineDraft> lines, String cefrLevel) {
    }

    /**
     * Trường null = giữ nguyên, riêng {@code evidenceLine} null = xoá câu căn cứ, vì null là giá trị hợp lệ của trường này.
     */
    record QuestionEdit(UUID questionId, String text, List<String> options, String answer, String explanation,
            Integer evidenceLine) {
    }

    /**
     * Trường null = giữ nguyên. Đổi {@code lines}/{@code voices}/{@code cefrLevel} thì bắt buộc có {@code audioToken} của
     * bản nghe thử sinh từ đúng lời thoại + giọng + cấp mới. Đổi {@code topic} hoặc {@code cefrLevel} thì bài xuống cuối
     * nhóm mới (API-40). {@code baseVersion} là {@code ClipDetail.version} của bản Admin đang sửa: bài đã bị sửa hoặc chuyển
     * nhóm từ đó thì 409 CLIP_CHANGED và không lưu gì (API-93); null = không so.
     */
    record UpdateCommand(String title, String topic, String cefrLevel, Map<String, String> voices, List<LineDraft> lines, List<QuestionEdit> questions,
            String audioToken, String baseVersion) {
    }

    /** Trường sắp xếp được phép (API-77). */
    java.util.Set<String> SORT_FIELDS = java.util.Set.of("title", "topic", "cefrLevel", "questionCount", "durationSec",
            "orderIndex", "createdAt");

    /** {@code sort}: trường:asc|desc; null = createdAt:desc. */
    record ClipFilter(String status, String topic, String cefrLevel, String q, String sort, int page, int limit) {
    }

    /** {@code hasAudio}: false = chưa có audio, learner chưa thấy bài. */
    record ClipSummary(UUID clipId, String title, String topic, String cefrLevel, int orderIndex, String status,
            Integer durationSec, boolean hasAudio, int questionCount, Instant createdAt, Instant retiredAt) {
    }

    record ClipPage(List<ClipSummary> items, int page, int limit, long total) {
    }

    /** Màn Kho đề (UC-19): bài nghe theo trạng thái (published | retired), topic, trình độ, tiêu đề. */
    ClipPage list(ClipFilter filter);

    /** id → tiêu đề bài nghe (nhãn đối tượng ở nhật ký, API-70); id không còn thì không có khoá. */
    java.util.Map<UUID, String> titles(java.util.Collection<UUID> clipIds);

    ClipDetail detail(UUID clipId);

    AudioPreview previewAudio(UUID adminId, UUID clipId, AudioRequest request);

    ClipDetail update(UUID adminId, UUID clipId, UpdateCommand command);

    record ClipPosition(UUID clipId, int orderIndex) {
    }

    /**
     * API-26, DE-5: đặt lại thứ tự bài nghe của một topic + cấp. {@code clipIds} phải là đúng tập bài đang phát hành của
     * nhóm, theo thứ tự mới; thiếu, thừa, trùng hoặc lẫn nhóm khác → 422 CLIP_ORDER_MISMATCH.
     */
    List<ClipPosition> reorder(UUID adminId, String topic, String cefrLevel, List<UUID> clipIds);

    ClipDetail retire(UUID adminId, UUID clipId);
}
