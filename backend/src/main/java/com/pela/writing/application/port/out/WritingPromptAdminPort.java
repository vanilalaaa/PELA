package com.pela.writing.application.port.out;

import com.pela.writing.application.port.in.WritingPromptAdminUseCase.PromptEdit;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase.PromptRow;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** question_bank (writing_prompt) cho Admin. */
public interface WritingPromptAdminPort {

    List<PromptRow> page(String status, String topic, String cefrLevel, String q, int offset, int limit);

    long count(String status, String topic, String cefrLevel, String q);

    Optional<PromptRow> find(UUID questionId);

    /** Như {@link #find} nhưng khoá dòng (FOR UPDATE) tới hết transaction của người gọi. */
    Optional<PromptRow> findForUpdate(UUID questionId);

    void update(UUID questionId, PromptEdit edit);

    void insert(com.pela.writing.application.port.in.WritingPromptAdminUseCase.NewPrompt prompt, float[] embedding,
            String embeddingModel);

    boolean retire(UUID questionId, Instant at);

    /** Topic khác nhau của đề Writing trong kho (mọi trạng thái), sắp theo tên. */
    java.util.List<String> topics();
}
