package com.pela.identity.domain;

import java.util.Optional;

/**
 * Định dạng ảnh đại diện được nhận (Profile.Edit.Avatar: JPG hoặc PNG). Nhận diện theo chữ ký đầu file,
 * không tin Content-Type client gửi.
 */
public enum AvatarFormat {
    JPEG("jpg", "image/jpeg"),
    PNG("png", "image/png");

    private static final byte[] PNG_SIGNATURE = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A};

    private final String extension;
    private final String contentType;

    AvatarFormat(String extension, String contentType) {
        this.extension = extension;
        this.contentType = contentType;
    }

    public String extension() {
        return extension;
    }

    public String contentType() {
        return contentType;
    }

    public static Optional<AvatarFormat> detect(byte[] content) {
        if (content == null) {
            return Optional.empty();
        }
        if (content.length >= 3 && (content[0] & 0xFF) == 0xFF && (content[1] & 0xFF) == 0xD8
                && (content[2] & 0xFF) == 0xFF) {
            return Optional.of(JPEG);
        }
        if (content.length >= PNG_SIGNATURE.length) {
            for (int i = 0; i < PNG_SIGNATURE.length; i++) {
                if (content[i] != PNG_SIGNATURE[i]) {
                    return Optional.empty();
                }
            }
            return Optional.of(PNG);
        }
        return Optional.empty();
    }
}
