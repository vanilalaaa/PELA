package com.pela.rag.application.port.in;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Admin.QuestionBank.Duplicates: cảnh báo đề Writing giống nhau ≥ {@code import.duplicate_similarity}. So với mọi đề
 * Writing đang dùng (mọi topic/level, không tính đề retired) và giữa các đề mới trong cùng một file nhập.
 */
public interface FindDuplicateWritingPromptsUseCase {

    /** @param excludeQuestionId đề đang sửa (không tự so với chính nó); null khi nhập đề mới */
    List<SimilarWritingPrompt> duplicates(String promptText, UUID excludeQuestionId);

    /**
     * Kiểm tra các đề trong một file nhập; chỉ trả cảnh báo cho đề có ít nhất một đề trùng.
     *
     * @param prompts thứ tự như trong file; {@link DuplicateWarning#promptIndex()} trỏ vào danh sách này
     */
    List<DuplicateWarning> checkImport(List<NewPrompt> prompts);

    /**
     * Như {@link #checkImport} và trả cả embedding của từng đề (RETRIEVAL_DOCUMENT) để lưu lại khi Admin bấm Lưu mà
     * không phải gọi AI lần nữa (BR-14).
     */
    ImportCheck checkImportWithEmbeddings(List<NewPrompt> prompts);

    /**
     * Kiểm lại một đề khi Admin đang chờ: chỉ so với kho đề ({@code inFile} rỗng, dùng {@link #duplicatesInFile}).
     * Giới hạn thời gian chờ khi Gemini báo 429 ngắn hơn {@link #checkImportWithEmbeddings} (chạy nền).
     */
    ImportCheck recheck(NewPrompt prompt);

    /**
     * So các đề trong cùng file bằng embedding đã có, không gọi AI. Chỉ so hai đề có vector cùng model.
     *
     * @return vị trí đề → các đề trùng với nó, giống nhất trước; đề không trùng thì không có khoá
     */
    Map<Integer, List<InFileDuplicate>> duplicatesInFile(List<EmbeddedPrompt> prompts);

    /** @param vector null = chưa có embedding, bỏ qua đề này khi so */
    record EmbeddedPrompt(NewPrompt prompt, float[] vector, String model) {
    }

    /** @param embeddings cùng thứ tự với đề nhập; {@code model} = ai.model.embedding lúc tính */
    record ImportCheck(List<DuplicateWarning> warnings, List<float[]> embeddings, String model) {
    }

    record NewPrompt(String text, String topic, String cefrLevel) {
    }

    /**
     * @param existing đề đang dùng trùng với đề mới (question_id, topic, cefr_level, similarity)
     * @param inFile   đề mới khác trong cùng file trùng với đề này
     */
    record DuplicateWarning(int promptIndex, List<SimilarWritingPrompt> existing, List<InFileDuplicate> inFile) {
    }

    /** @param otherIndex vị trí của đề trùng trong cùng file */
    record InFileDuplicate(int otherIndex, String topic, String cefrLevel, double similarity) {
    }
}
