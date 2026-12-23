package com.pela.platform.domain;

import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

/** Ảnh chụp đính kèm báo cáo sự cố (UC-31): chỉ JPEG/PNG, đường dẫn {@code {userId}/{uuid}.{jpg|png}} do server cấp. */
public final class ReportScreenshot {

    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A};
    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF};
    private static final Pattern FILE = Pattern.compile(
            "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(jpg|png)");

    private ReportScreenshot() {
    }

    /** Phần mở rộng của kiểu được nhận; rỗng nếu không phải image/jpeg hay image/png. */
    public static Optional<String> extension(String contentType) {
        if (contentType == null) {
            return Optional.empty();
        }
        return switch (contentType.toLowerCase(Locale.ROOT)) {
            case "image/jpeg" -> Optional.of("jpg");
            case "image/png" -> Optional.of("png");
            default -> Optional.empty();
        };
    }

    public static String path(UUID userId, UUID imageId, String extension) {
        return userId + "/" + imageId + "." + extension;
    }

    /** Đường dẫn có đúng dạng server cấp cho người này không. */
    public static boolean belongsTo(UUID userId, String path) {
        String folder = userId + "/";
        return path != null && path.startsWith(folder) && FILE.matcher(path.substring(folder.length())).matches();
    }

    /** Nội dung thật là JPEG hoặc PNG và khớp phần mở rộng của {@code path}. */
    public static boolean matchesContent(String path, byte[] content) {
        return startsWith(content, path.endsWith(".png") ? PNG : JPEG);
    }

    private static boolean startsWith(byte[] content, byte[] signature) {
        if (content == null || content.length < signature.length) {
            return false;
        }
        for (int i = 0; i < signature.length; i++) {
            if (content[i] != signature[i]) {
                return false;
            }
        }
        return true;
    }
}
