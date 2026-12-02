package com.pela.identity.application.port.out;

import com.pela.identity.domain.AvatarFormat;

/** Thu nhỏ ảnh để cạnh dài nhất không quá {@code maxPx} (giữ tỉ lệ, không phóng to), giữ nguyên định dạng. */
public interface ImageResizePort {

    /** @throws InvalidImageException nếu không đọc được ảnh hoặc ảnh quá lớn để giải mã an toàn */
    byte[] fitWithin(byte[] content, AvatarFormat format, int maxPx);

    class InvalidImageException extends RuntimeException {
        public InvalidImageException(String message) {
            super(message);
        }

        public InvalidImageException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
