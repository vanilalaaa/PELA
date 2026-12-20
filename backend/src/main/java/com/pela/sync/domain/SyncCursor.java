package com.pela.sync.domain;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;

/**
 * Cursor của GET /sync/pull; client chỉ lưu và gửi lại nguyên văn.
 *
 * @param since         transaction bắt đầu của đợt kéo này; null = kéo toàn bộ
 * @param until         mốc chụp ở trang đầu, thành {@code since} của đợt kéo sau
 * @param table         thứ tự bảng đang kéo dở; -1 = đợt kéo trước đã xong
 * @param afterId       id cuối đã trả của bảng đó
 * @param configVersion bản cấu hình đã gửi (K37)
 * @param startedAt     lúc bắt đầu đợt kéo, để biết dấu xoá còn đủ không
 */
public record SyncCursor(UUID userId, String cefrLevel, String since, String until, int table, String afterId,
        String configVersion, Instant startedAt) {

    private static final String VERSION = "1";
    private static final int PARTS = 9;

    public boolean finished() {
        return table < 0;
    }

    public String encode() {
        String raw = String.join("|", VERSION, userId.toString(), cefrLevel, since == null ? "" : since, until,
                Integer.toString(table), afterId, configVersion, Long.toString(startedAt.getEpochSecond()));
        return Base64.getUrlEncoder().withoutPadding().encodeToString(raw.getBytes(StandardCharsets.UTF_8));
    }

    /** Rỗng nếu không đọc được (phiên bản cũ, bị sửa). */
    public static Optional<SyncCursor> decode(String encoded) {
        try {
            String[] p = new String(Base64.getUrlDecoder().decode(encoded), StandardCharsets.UTF_8).split("\\|", -1);
            if (p.length != PARTS || !p[0].equals(VERSION)) {
                return Optional.empty();
            }
            if (!p[3].isEmpty()) {
                Long.parseUnsignedLong(p[3]);
            }
            Long.parseUnsignedLong(p[4]);
            return Optional.of(new SyncCursor(UUID.fromString(p[1]), p[2], p[3].isEmpty() ? null : p[3], p[4],
                    Integer.parseInt(p[5]), p[6], p[7], Instant.ofEpochSecond(Long.parseLong(p[8]))));
        } catch (RuntimeException e) {
            return Optional.empty();
        }
    }
}
