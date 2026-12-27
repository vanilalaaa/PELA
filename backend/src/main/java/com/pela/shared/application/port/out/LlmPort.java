package com.pela.shared.application.port.out;

import java.time.Duration;
import java.util.List;
import java.util.Map;

/**
 * Sinh JSON có cấu trúc từ prompt_template (MNT-4). Model, temperature, schema đọc từ cấu hình/template.
 * Lỗi ném dưới dạng {@link AiCallException} với Kind TIMEOUT, INVALID_JSON, SAFETY_BLOCKED, RATE_LIMITED,
 * UPSTREAM_ERROR. Output chỉ được trả khi đã parse và qua Bean Validation.
 */
public interface LlmPort {

    <T> LlmResult<T> generateJson(String templateName, Map<String, String> vars, Class<T> responseType, Duration timeout);

    /**
     * Như {@link #generateJson(String, Map, Class, Duration)} kèm tệp gửi dạng inline data (vd PDF khi trích đề). Bản
     * cài đặt không hỗ trợ tệp thì ném {@link UnsupportedOperationException}.
     */
    default <T> LlmResult<T> generateJson(String templateName, Map<String, String> vars, List<Attachment> attachments,
            Class<T> responseType, Duration timeout) {
        if (attachments == null || attachments.isEmpty()) {
            return generateJson(templateName, vars, responseType, timeout);
        }
        throw new UnsupportedOperationException("Attachments are not supported by " + getClass().getSimpleName());
    }

    /** Tệp gửi kèm prompt; không in nội dung. */
    record Attachment(String mimeType, byte[] data) {

        @Override
        public String toString() {
            return "Attachment[mimeType=" + mimeType + ", bytes=" + (data == null ? 0 : data.length) + "]";
        }
    }

    /** @param templateVersion version prompt đã dùng (ghi vào writing_submission.prompt_version…) */
    record LlmResult<T>(T value, int templateVersion, String model) {
    }
}
