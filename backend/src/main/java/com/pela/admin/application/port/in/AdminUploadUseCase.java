package com.pela.admin.application.port.in;

import java.util.UUID;

/**
 * UC-18, UC-19: cấp URL ký để Admin web tải tệp lớn thẳng lên Storage (bucket imports, riêng tư). {@code purpose}:
 * image (ảnh từ vựng) | writing_file (tệp đề Writing, P15). Trả {@code path} để gửi kèm khi tạo job / sửa nội dung.
 */
public interface AdminUploadUseCase {

    record UploadRequest(String purpose, String filename, String contentType, long bytes) {
    }

    record SignedUpload(String bucket, String path, String uploadUrl) {
    }

    SignedUpload sign(UUID adminId, UploadRequest request);
}
