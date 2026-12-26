package com.pela.listening.application.usecase;

import com.pela.listening.application.port.out.ListeningClipPort.Line;
import com.pela.listening.application.port.out.ListeningClipPort.StoredClip;
import com.pela.listening.application.port.out.ListeningClipPort.StoredQuestion;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.TreeMap;

/**
 * Phiên bản nội dung của bài nghe đã lưu (API-93): đổi khi bất kỳ phần nào Admin sửa được đổi, để nhận ra trang mở từ trước
 * đã cũ. Không tính {@code orderIndex}: sắp lại thứ tự hoặc bài khác rời nhóm không làm bản đang sửa thành cũ.
 */
final class ClipVersion {

    private ClipVersion() {
    }

    static String of(StoredClip c) {
        StringBuilder canonical = new StringBuilder();
        add(canonical, c.title(), c.topic(), c.cefrLevel(), c.status(), c.audioPath());
        add(canonical, c.transcript().size());
        for (Line l : c.transcript()) {
            add(canonical, l.speaker(), l.en(), l.vi());
        }
        add(canonical, c.voices().size());
        new TreeMap<>(c.voices()).forEach((speaker, voice) -> add(canonical, speaker, voice));
        for (StoredQuestion q : c.questions()) {
            add(canonical, q.questionId(), q.type(), q.text(), q.answer(), q.explanation(), q.evidenceLine(), q.status(),
                    q.options().size());
            q.options().forEach(o -> add(canonical, o));
        }
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(canonical.toString().getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is not available", e);
        }
    }

    /** Kèm độ dài để hai cách chia chữ khác nhau không ra cùng một chuỗi. */
    private static void add(StringBuilder out, Object... values) {
        for (Object value : values) {
            String text = value == null ? "" : value.toString();
            out.append(value == null ? "-" : text.length()).append(':').append(text);
        }
    }
}
