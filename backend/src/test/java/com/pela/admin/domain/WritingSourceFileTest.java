package com.pela.admin.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.pela.admin.domain.WritingSourceFile.Format;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class WritingSourceFileTest {

    @Test
    void detectsByMagicBytesNotByName() {
        assertThat(WritingSourceFile.detect("%PDF-1.7\n...".getBytes(StandardCharsets.US_ASCII))).isEqualTo(Format.PDF);
        assertThat(WritingSourceFile.detect(new byte[] {'P', 'K', 3, 4, 0, 0})).isEqualTo(Format.DOCX);
        assertThat(WritingSourceFile.detect(new byte[] {(byte) 0xD0, (byte) 0xCF, 0x11, (byte) 0xE0, (byte) 0xA1,
            (byte) 0xB1, 0x1A, (byte) 0xE1, 0})).isEqualTo(Format.DOC_LEGACY);
        assertThat(WritingSourceFile.detect("Write an email.".getBytes(StandardCharsets.UTF_8))).isEqualTo(Format.TXT);
        assertThat(WritingSourceFile.detect(new byte[] {(byte) 0x89, 'P', 'N', 'G', 0})).isEqualTo(Format.UNKNOWN);
        assertThat(WritingSourceFile.detect(new byte[0])).isEqualTo(Format.UNKNOWN);
    }

    @Test
    void textDropsTheBomAndRejectsBinaryOrInvalidUtf8() {
        byte[] bom = {(byte) 0xEF, (byte) 0xBB, (byte) 0xBF, 'H', 'i'};
        assertThat(WritingSourceFile.utf8Text(bom)).contains("Hi");
        assertThat(WritingSourceFile.utf8Text("Đề viết".getBytes(StandardCharsets.UTF_8))).contains("Đề viết");
        assertThat(WritingSourceFile.utf8Text(new byte[] {'a', 0, 'b'})).isEmpty();
        assertThat(WritingSourceFile.utf8Text(new byte[] {(byte) 0xC3, 0x28})).isEmpty();
    }

    @Test
    void onlyPdfDocxAndTxtAreSupported() {
        assertThat(Format.PDF.supported()).isTrue();
        assertThat(Format.DOCX.supported()).isTrue();
        assertThat(Format.TXT.supported()).isTrue();
        assertThat(Format.DOC_LEGACY.supported()).isFalse();
        assertThat(Format.UNKNOWN.supported()).isFalse();
    }
}
