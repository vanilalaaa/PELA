package com.pela.admin.domain;

import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.Optional;

/**
 * Loại tệp đề Writing nhập vào (UC-19, Admin.QuestionBank.ImportWriting), nhận theo magic bytes, không theo đuôi tên
 * tệp. .doc (Word nhị phân cũ) không đọc được: Admin lưu lại thành .docx hoặc .pdf (ADR 0015).
 */
public final class WritingSourceFile {

    public enum Format {
        /** {@code %PDF-}: gửi Gemini dạng inline data. */
        PDF("application/pdf"),
        /** Zip OOXML ({@code PK\3\4}): tự tách chữ từ word/document.xml. */
        DOCX("application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
        /** UTF-8 (có hoặc không BOM), không có byte NUL. */
        TXT("text/plain"),
        /** OLE2 ({@code D0 CF 11 E0 A1 B1 1A E1}): Word 97-2003, không hỗ trợ. */
        DOC_LEGACY("application/msword"),
        UNKNOWN("application/octet-stream");

        private final String mimeType;

        Format(String mimeType) {
            this.mimeType = mimeType;
        }

        public String mimeType() {
            return mimeType;
        }

        public boolean supported() {
            return this == PDF || this == DOCX || this == TXT;
        }
    }

    private static final byte[] PDF_MAGIC = {'%', 'P', 'D', 'F', '-'};
    private static final byte[] ZIP_MAGIC = {'P', 'K', 3, 4};
    private static final byte[] OLE_MAGIC = {(byte) 0xD0, (byte) 0xCF, 0x11, (byte) 0xE0, (byte) 0xA1, (byte) 0xB1, 0x1A,
        (byte) 0xE1};
    private static final byte[] UTF8_BOM = {(byte) 0xEF, (byte) 0xBB, (byte) 0xBF};

    private WritingSourceFile() {
    }

    public static Format detect(byte[] content) {
        if (content == null || content.length == 0) {
            return Format.UNKNOWN;
        }
        if (startsWith(content, PDF_MAGIC)) {
            return Format.PDF;
        }
        if (startsWith(content, OLE_MAGIC)) {
            return Format.DOC_LEGACY;
        }
        if (startsWith(content, ZIP_MAGIC)) {
            return Format.DOCX;
        }
        return utf8Text(content).isPresent() ? Format.TXT : Format.UNKNOWN;
    }

    /** Chuỗi UTF-8 đã bỏ BOM; rỗng nếu không phải UTF-8 hợp lệ hoặc có byte NUL (tệp nhị phân). */
    public static Optional<String> utf8Text(byte[] content) {
        int offset = startsWith(content, UTF8_BOM) ? UTF8_BOM.length : 0;
        for (int i = offset; i < content.length; i++) {
            if (content[i] == 0) {
                return Optional.empty();
            }
        }
        try {
            return Optional.of(StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(content, offset, content.length - offset))
                    .toString());
        } catch (CharacterCodingException e) {
            return Optional.empty();
        }
    }

    private static boolean startsWith(byte[] content, byte[] prefix) {
        if (content.length < prefix.length) {
            return false;
        }
        for (int i = 0; i < prefix.length; i++) {
            if (content[i] != prefix[i]) {
                return false;
            }
        }
        return true;
    }
}
