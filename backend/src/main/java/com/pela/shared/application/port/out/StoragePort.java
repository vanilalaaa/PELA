package com.pela.shared.application.port.out;

import java.time.Duration;

/**
 * Lưu file ở Supabase Storage (bucket riêng tư). Chỉ backend gọi bằng service role key; client chỉ nhận URL ký tạm.
 * Lỗi kết nối / HTTP ném {@link StorageException}.
 */
public interface StoragePort {

    /** Bucket file Admin nhập (CSV, audio TTS nghe thử); không phát cho learner. */
    String IMPORTS_BUCKET = "imports";
    /** Bucket audio bài nghe đã lưu (BR-37). */
    String LISTENING_AUDIO_BUCKET = "listening-audio";
    /** Ảnh đại diện learner (Profile.Edit.Avatar); client nhận URL ký tạm. */
    String AVATARS_BUCKET = "avatars";
    /** Ảnh/audio từ vựng, đọc công khai, chỉ backend ghi (ADR 0010). */
    String VOCABULARY_MEDIA_BUCKET = "vocabulary-media";
    /** Ảnh chụp đính kèm báo cáo sự cố (UC-31, SEC-7); learner tải lên bằng URL ký, chỉ Admin xem. */
    String APP_REPORT_SCREENSHOTS_BUCKET = "app-report-screenshots";

    /** Thời hạn URL tải lên của {@link #signedUploadUrl} (Supabase cố định 2 giờ). */
    java.time.Duration SIGNED_UPLOAD_TTL = java.time.Duration.ofHours(2);

    /** Ghi đè nếu đã có. */
    void upload(String bucket, String path, byte[] content, String contentType);

    /** @throws ObjectNotFoundException tệp không tồn tại; lỗi khác là {@link StorageException} */
    byte[] download(String bucket, String path);

    /** Sao chép object (có thể khác bucket); ghi đè nếu đích đã có. */
    void copy(String fromBucket, String fromPath, String toBucket, String toPath);

    /** Xoá; không có object thì bỏ qua. */
    void delete(String bucket, String path);

    /** Đường dẫn đầy đủ của các object nằm ngay trong thư mục {@code folder} (không đệ quy, không gồm thư mục con). */
    java.util.List<String> list(String bucket, String folder);

    /**
     * URL để client tải file thẳng lên Storage (PUT, không qua backend); Supabase cho URL này hiệu lực 2 giờ, chỉ dùng
     * một lần cho đúng {@code path}.
     */
    String signedUploadUrl(String bucket, String path);

    /** URL đọc công khai của object trong bucket public (không gọi mạng). */
    String publicUrl(String bucket, String path);

    /** URL tải trực tiếp, hết hạn sau {@code ttl}. */
    String signedUrl(String bucket, String path, Duration ttl);

    /** Ký nhiều object trong một lần gọi; object không ký được thì không có trong kết quả ({@code path → URL}). */
    java.util.Map<String, String> signedUrls(String bucket, java.util.Collection<String> paths, Duration ttl);

    class StorageException extends RuntimeException {
        public StorageException(String message, Throwable cause) {
            super(message, cause);
        }
    }

    /** Storage trả lời rõ là không có tệp này (khác với Storage không phản hồi hoặc thiếu bucket). */
    class ObjectNotFoundException extends StorageException {
        public ObjectNotFoundException(String message) {
            super(message, null);
        }
    }
}
