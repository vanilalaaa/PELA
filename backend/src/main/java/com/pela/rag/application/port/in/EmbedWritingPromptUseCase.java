package com.pela.rag.application.port.in;

import java.util.UUID;

/**
 * BR-14: đề Writing được lưu cùng embedding trong cùng transaction với thao tác lưu/sửa của Admin. Module admin gọi
 * {@link #embedForStorage} trước khi mở transaction (không giữ kết nối DB lúc chờ AI; lỗi {@code AiCallException} thì
 * không lưu gì), rồi ghi vector trong transaction của mình.
 */
public interface EmbedWritingPromptUseCase {

    /**
     * Embed nội dung đề trước khi INSERT (đề active phải có embedding — chk_active_prompt_has_embedding). Người gọi
     * ghi {@code vector} và {@code model} vào question_bank.embedding_vector / embedding_model.
     */
    PromptEmbedding embedForStorage(String promptText);

    /** Sau khi sửa nội dung đề: ghi vector của nội dung mới vào chính dòng đó (cùng transaction của người gọi). */
    void store(UUID questionId, PromptEmbedding embedding);

    record PromptEmbedding(float[] vector, String model) {
    }
}
