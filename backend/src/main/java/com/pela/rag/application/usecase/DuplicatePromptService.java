package com.pela.rag.application.usecase;

import com.pela.rag.application.port.in.FindDuplicateWritingPromptsUseCase;
import com.pela.rag.application.port.in.SimilarWritingPrompt;
import com.pela.rag.application.port.out.WritingPromptVectorPort;
import com.pela.shared.application.port.out.AiCallException;
import com.pela.shared.application.port.out.EmbeddingPort;
import com.pela.shared.application.port.out.EmbeddingPort.TaskType;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.usecase.AiRetry;
import com.pela.shared.domain.vector.VectorMath;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** Admin.QuestionBank.Duplicates: cảnh báo đề Writing sắp nhập giống đề đang dùng hoặc giống đề khác trong file. */
@Service
public class DuplicatePromptService implements FindDuplicateWritingPromptsUseCase {

    static final String THRESHOLD_SETTING = "import.duplicate_similarity";
    static final String MAX_RESULTS_SETTING = "import.duplicate_max_results";
    static final String MODEL_SETTING = "ai.model.embedding";

    private final WritingPromptVectorPort prompts;
    private final EmbeddingPort embedding;
    private final SettingsPort settings;
    private final AiRetry retry;

    public DuplicatePromptService(WritingPromptVectorPort prompts, EmbeddingPort embedding, SettingsPort settings,
            AiRetry retry) {
        this.prompts = prompts;
        this.embedding = embedding;
        this.settings = settings;
        this.retry = retry;
    }

    @Override
    public List<SimilarWritingPrompt> duplicates(String promptText, UUID excludeQuestionId) {
        return existingDuplicates(embed(promptText, duringRequest()), excludeQuestionId);
    }

    @Override
    public List<DuplicateWarning> checkImport(List<NewPrompt> newPrompts) {
        return checkImportWithEmbeddings(newPrompts).warnings();
    }

    @Override
    public ImportCheck checkImportWithEmbeddings(List<NewPrompt> newPrompts) {
        return check(newPrompts, AiRetry.Options.rateLimit());
    }

    @Override
    public ImportCheck recheck(NewPrompt prompt) {
        return check(List.of(prompt), duringRequest());
    }

    private ImportCheck check(List<NewPrompt> newPrompts, AiRetry.Options options) {
        String model = settings.requiredString(MODEL_SETTING);
        List<float[]> vectors = newPrompts.stream().map(p -> embed(p.text(), options)).toList();
        List<EmbeddedPrompt> embedded = new ArrayList<>();
        for (int i = 0; i < newPrompts.size(); i++) {
            embedded.add(new EmbeddedPrompt(newPrompts.get(i), vectors.get(i), model));
        }
        Map<Integer, List<InFileDuplicate>> inFile = duplicatesInFile(embedded);
        List<DuplicateWarning> warnings = new ArrayList<>();
        for (int i = 0; i < newPrompts.size(); i++) {
            List<SimilarWritingPrompt> existing = existingDuplicates(vectors.get(i), null);
            List<InFileDuplicate> others = inFile.getOrDefault(i, List.of());
            if (!existing.isEmpty() || !others.isEmpty()) {
                warnings.add(new DuplicateWarning(i, existing, others));
            }
        }
        return new ImportCheck(warnings, vectors, model);
    }

    @Override
    public Map<Integer, List<InFileDuplicate>> duplicatesInFile(List<EmbeddedPrompt> embedded) {
        double threshold = settings.requiredDouble(THRESHOLD_SETTING);
        Map<Integer, List<InFileDuplicate>> found = new TreeMap<>();
        for (int i = 0; i < embedded.size(); i++) {
            List<InFileDuplicate> others = new ArrayList<>();
            for (int j = 0; j < embedded.size(); j++) {
                if (j == i || !comparable(embedded.get(i), embedded.get(j))) {
                    continue;
                }
                double similarity = VectorMath.cosineSimilarity(embedded.get(i).vector(), embedded.get(j).vector());
                if (similarity >= threshold) {
                    NewPrompt other = embedded.get(j).prompt();
                    others.add(new InFileDuplicate(j, other.topic(), other.cefrLevel(), similarity));
                }
            }
            if (!others.isEmpty()) {
                others.sort(Comparator.comparingDouble(InFileDuplicate::similarity).reversed()
                        .thenComparingInt(InFileDuplicate::otherIndex));
                found.put(i, others);
            }
        }
        return found;
    }

    private static boolean comparable(EmbeddedPrompt a, EmbeddedPrompt b) {
        return a.vector() != null && b.vector() != null && Objects.equals(a.model(), b.model());
    }

    private AiRetry.Options duringRequest() {
        return retry.duringRequest(EnumSet.of(AiCallException.Kind.RATE_LIMITED));
    }

    private List<SimilarWritingPrompt> existingDuplicates(float[] vector, UUID excludeQuestionId) {
        return prompts.similarAtLeast(vector, settings.requiredDouble(THRESHOLD_SETTING),
                settings.requiredInt(MAX_RESULTS_SETTING), excludeQuestionId);
    }

    /** Đề so với đề (cùng loại văn bản) nên dùng RETRIEVAL_DOCUMENT như lúc lưu. */
    private float[] embed(String text, AiRetry.Options options) {
        return retry.call(() -> embedding.embed(text, TaskType.RETRIEVAL_DOCUMENT), options);
    }
}
