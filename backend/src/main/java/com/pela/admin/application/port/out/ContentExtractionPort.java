package com.pela.admin.application.port.out;

import com.pela.admin.domain.WritingSourceFile.Format;
import java.util.List;

/**
 * Trích đề Writing từ tệp nhập (UC-19, Bảng 3.5 "Trích đề Writing từ tệp nhập"). Output đã theo JSON schema của
 * prompt_template writing_extraction và qua Bean Validation. Lỗi AI ném
 * {@link com.pela.shared.application.port.out.AiCallException}; tệp không đọc được ném {@link UnreadableFileException}.
 */
public interface ContentExtractionPort {

    /**
     * @param format     đã nhận theo magic bytes; chỉ PDF, DOCX, TXT
     * @param topics     topic hợp lệ, đưa vào prompt
     * @param maxPrompts số đề tối đa yêu cầu model trả
     */
    record ExtractionRequest(byte[] content, Format format, List<String> topics, int maxPrompts) {

        @Override
        public String toString() {
            return "ExtractionRequest[format=" + format + ", bytes=" + (content == null ? 0 : content.length) + "]";
        }
    }

    /** Một đề model trích ra, chưa kiểm luật nghiệp vụ. {@code scoringNoteSource}: file | ai_suggested. */
    record ExtractedPrompt(String promptText, String taskType, String topic, String cefrLevel, Integer minWords,
            Integer maxWords, String scoringNote, String scoringNoteSource, Integer order) {
    }

    List<ExtractedPrompt> extract(ExtractionRequest request);

    /** Tệp không tách được chữ (vd zip không phải .docx, .docx hỏng, tệp không có chữ). */
    class UnreadableFileException extends RuntimeException {

        public UnreadableFileException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
