package com.pela.writing.application.port.out;

import com.pela.writing.application.port.in.WritingPromptAdminUseCase.PromptEdit;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase.PromptRow;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** question_bank (writing_prompt) cho Admin. */
public interface WritingPromptAdminPort {

    /** Trường null = không lọc. */
    record Filter(String status, String topic, String cefrLevel, String taskType, String q) {
    }

    /** @param sortField thuộc WritingPromptAdminUseCase.SORT_FIELDS; giá trị trống luôn xếp cuối */
    List<PromptRow> page(Filter filter, String sortField, boolean ascending, int offset, int limit);

    long count(Filter filter);

    /** id → chữ của đề Writing (nhãn đối tượng ở nhật ký, API-70); id không còn thì không có khoá. */
    java.util.Map<UUID, String> texts(java.util.Collection<UUID> questionIds);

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
