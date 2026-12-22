package com.pela.shared.application.port.out;

/**
 * Embedding văn bản cho RAG / phát hiện đề trùng. Trả vector đã chuẩn hoá L2, số chiều theo
 * {@code ai.embedding.dimensions} (768). Lỗi ném {@link AiCallException}.
 */
public interface EmbeddingPort {

    /** Thời gian chờ đọc từ {@code ai.embedding_timeout_ms}. */
    float[] embed(String text, TaskType taskType);

    /** Chờ tối đa {@code timeout} (vd phần ngân sách còn lại khi tạo đề). Bản giả bỏ qua timeout. */
    default float[] embed(String text, TaskType taskType, java.time.Duration timeout) {
        return embed(text, taskType);
    }

    enum TaskType {
        /** Văn bản được lưu để tìm kiếm (đề Writing trong question_bank). */
        RETRIEVAL_DOCUMENT,
        /** Câu truy vấn lúc tìm kiếm. */
        RETRIEVAL_QUERY
    }
}
