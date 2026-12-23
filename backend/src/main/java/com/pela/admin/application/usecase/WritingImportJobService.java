package com.pela.admin.application.usecase;

import com.pela.admin.application.port.in.WritingImportJobUseCase;
import com.pela.admin.application.port.out.ContentExtractionPort;
import com.pela.admin.application.port.out.ContentExtractionPort.ExtractedPrompt;
import com.pela.admin.application.port.out.ContentExtractionPort.ExtractionRequest;
import com.pela.admin.application.port.out.ContentExtractionPort.UnreadableFileException;
import com.pela.admin.application.port.out.ImportJobPort;
import com.pela.admin.application.port.out.ImportJobPort.SourceFile;
import com.pela.admin.application.port.out.ImportJobPort.StoredJob;
import com.pela.admin.application.port.out.ImportTriggerPort;
import com.pela.admin.application.port.out.WritingImportJobPort;
import com.pela.admin.application.port.out.WritingImportJobPort.Snapshot;
import com.pela.admin.application.port.out.WritingImportJobPort.StoredEmbedding;
import com.pela.admin.application.port.out.WritingImportJobPort.WritingPreview;
import com.pela.admin.domain.WritingImportItem;
import com.pela.admin.domain.WritingImportItem.Duplicate;
import com.pela.admin.domain.WritingImportItem.Issue;
import com.pela.admin.domain.WritingSourceFile;
import com.pela.admin.domain.WritingSourceFile.Format;
import com.pela.rag.application.port.in.EmbedWritingPromptUseCase;
import com.pela.rag.application.port.in.FindDuplicateWritingPromptsUseCase;
import com.pela.rag.application.port.in.FindDuplicateWritingPromptsUseCase.DuplicateWarning;
import com.pela.rag.application.port.in.FindDuplicateWritingPromptsUseCase.EmbeddedPrompt;
import com.pela.rag.application.port.in.FindDuplicateWritingPromptsUseCase.ImportCheck;
import com.pela.shared.application.port.out.AdminAuditPort;
import com.pela.shared.application.port.out.AiCallException;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.StoragePort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.application.usecase.AiRetry;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.ServiceUnavailableException;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase.FieldIssue;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase.NewPrompt;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/** Xem {@link WritingImportJobUseCase}. Không log nội dung tệp hay đề. */
@Service
public class WritingImportJobService implements WritingImportJobUseCase {

    static final String MAX_FILE_MB = "import.max_file_mb";
    static final String MAX_PROMPTS = "import.writing_max_prompts";
    static final String EMBEDDING_MODEL = "ai.model.embedding";
    /** Bị giới hạn hạn mức (không phải theo ngày) sau khi đã backoff: chờ ít nhất chừng này rồi chạy lại. */
    static final String RATE_LIMIT_DELAY_MS = "ai.rate_limit.max_retry_after_ms";
    private static final String TARGET = "import_job";
    private static final String IN_FILE = "DUPLICATE_IN_FILE";
    private static final String CHECK_UNAVAILABLE = "DUPLICATE_CHECK_UNAVAILABLE";

    private static final Logger log = LoggerFactory.getLogger(WritingImportJobService.class);

    private final ImportJobPort jobs;
    private final WritingImportJobPort previews;
    private final ImportTriggerPort trigger;
    private final ContentExtractionPort extraction;
    private final FindDuplicateWritingPromptsUseCase duplicates;
    private final EmbedWritingPromptUseCase embedding;
    private final WritingPromptAdminUseCase writing;
    private final StoragePort storage;
    private final AdminAuditPort audit;
    private final TransactionPort tx;
    private final SettingsPort settings;
    private final IdGeneratorPort ids;
    private final ClockPort clock;
    private final AiRetry retry;

    public WritingImportJobService(ImportJobPort jobs, WritingImportJobPort previews, ImportTriggerPort trigger,
            ContentExtractionPort extraction, FindDuplicateWritingPromptsUseCase duplicates,
            EmbedWritingPromptUseCase embedding, WritingPromptAdminUseCase writing, StoragePort storage,
            AdminAuditPort audit, TransactionPort tx, SettingsPort settings, IdGeneratorPort ids, ClockPort clock,
            AiRetry retry) {
        this.jobs = jobs;
        this.previews = previews;
        this.trigger = trigger;
        this.extraction = extraction;
        this.duplicates = duplicates;
        this.embedding = embedding;
        this.writing = writing;
        this.storage = storage;
        this.audit = audit;
        this.tx = tx;
        this.settings = settings;
        this.ids = ids;
        this.clock = clock;
        this.retry = retry;
    }

    // ------------------------------------------------------------------ tạo job

    @Override
    public WritingJobView create(UUID adminId, String objectPath, String fileName) {
        String path = objectPath == null ? "" : objectPath.strip();
        // Chỉ nhận tệp do /admin/uploads cấp cho chính Admin này (không đọc được object tuỳ ý trong bucket)
        if (!path.startsWith("uploads/" + KIND + "/" + adminId + "/") || path.contains("..")) {
            throw new ValidationFailedException("VALIDATION_FAILED", "objectPath is not an upload of this admin",
                    List.of(Map.of("field", "objectPath", "code", "OBJECT_PATH_INVALID")));
        }
        byte[] bytes;
        try {
            bytes = storage.download(StoragePort.IMPORTS_BUCKET, path);
        } catch (StoragePort.StorageException e) {
            throw new ValidationFailedException("FILE_NOT_UPLOADED", "The file was not found in storage", null);
        }
        if (bytes == null || bytes.length == 0) {
            throw new ValidationFailedException("FILE_EMPTY", "File is empty", null);
        }
        long maxBytes = (long) settings.requiredInt(MAX_FILE_MB) * 1024 * 1024;
        if (bytes.length > maxBytes) {
            throw new ValidationFailedException("FILE_TOO_LARGE", "File exceeds the size limit",
                    Map.of("maxBytes", maxBytes, "bytes", bytes.length));
        }
        Format format = WritingSourceFile.detect(bytes);
        if (!format.supported()) {
            throw unsupported(format);
        }
        UUID jobId = ids.newId();
        String name = fileName == null || fileName.isBlank() ? path.substring(path.lastIndexOf('/') + 1)
                : fileName.strip();
        tx.inTransaction(() -> {
            jobs.insert(jobId, KIND, new SourceFile(path, bytes.length, name), adminId, clock.now());
            audit.record(adminId, "import.create", TARGET, jobId.toString(), Map.of("kind", KIND,
                    "format", format.name(), "bytes", bytes.length));
            return null;
        });
        trigger.processSoon(jobId);
        return get(jobId);
    }

    static ValidationFailedException unsupported(Format format) {
        if (format == Format.DOC_LEGACY) {
            return new ValidationFailedException("UNSUPPORTED_FILE_TYPE",
                    "Word 97-2003 (.doc) files are not supported: save the file as .docx or .pdf and upload it again",
                    Map.of("detected", "doc", "accepted", List.of("docx", "pdf", "txt")));
        }
        return new ValidationFailedException("UNSUPPORTED_FILE_TYPE", "Writing imports accept .docx, .pdf or .txt",
                Map.of("accepted", List.of("docx", "pdf", "txt")));
    }

    // ------------------------------------------------------------------ đọc

    @Override
    public WritingJobView get(UUID jobId) {
        StoredJob job = load(jobId);
        WritingPreview preview = previews.snapshot(jobId).map(Snapshot::preview).orElse(emptyPreview());
        List<Boolean> edited = preview.items().stream().map(i -> i.editedFrom(preview.originals())).toList();
        return new WritingJobView(job.jobId(), job.kind(), job.status(), job.attempts(), job.error(), job.createdAt(),
                job.finishedAt(), job.file() == null ? null : job.file().filename(), preview.items(), edited,
                preview.issues(), preview.savedItemIds());
    }

    @Override
    public boolean isWritingJob(UUID jobId) {
        return jobs.find(jobId).map(j -> KIND.equals(j.kind())).orElse(false);
    }

    // ------------------------------------------------------------------ xử lý nền

    @Override
    public void process(UUID jobId) {
        StoredJob job = jobs.find(jobId).orElse(null);
        if (job == null || !KIND.equals(job.kind()) || !jobs.claim(jobId)) {
            return;
        }
        try {
            run(job);
        } catch (RuntimeException e) {
            log.warn("Writing import failed: job={}, {}", jobId, e.getClass().getSimpleName());
            previews.failed(jobId, "EXTRACTION_FAILED", List.of(), clock.now());
        }
    }

    private void run(StoredJob job) {
        UUID jobId = job.jobId();
        byte[] bytes = storage.download(StoragePort.IMPORTS_BUCKET, job.file().path());
        Format format = WritingSourceFile.detect(bytes);
        if (!format.supported()) {
            previews.failed(jobId, "UNSUPPORTED_FILE_TYPE", List.of(), clock.now());
            return;
        }
        List<String> topics = writing.topics();
        int maxPrompts = settings.requiredInt(MAX_PROMPTS);

        List<ExtractedPrompt> extracted;
        try {
            extracted = retry.call(() -> extraction.extract(new ExtractionRequest(bytes, format, topics, maxPrompts)),
                    AiRetry.Options.rateLimit());
        } catch (UnreadableFileException e) {
            previews.failed(jobId, "UNSUPPORTED_FILE_TYPE", List.of(), clock.now());
            return;
        } catch (AiCallException e) {
            onExtractionError(jobId, e);
            return;
        }

        List<Issue> issues = new ArrayList<>();
        List<WritingImportItem> items = toItems(extracted, maxPrompts, issues);
        if (items.isEmpty()) {
            previews.failed(jobId, "EXTRACTION_FAILED", issues, clock.now());
            return;
        }
        for (int i = 0; i < items.size(); i++) {
            issues.addAll(ruleIssues(i, items.get(i), topics));
        }
        List<StoredEmbedding> embeddings = new ArrayList<>();
        items = withDuplicates(items, embeddings, issues);
        previews.previewReady(jobId, new WritingPreview(items, items, embeddings, issues, List.of()), clock.now());
        log.info("Writing import preview ready: job={}, items={}, issues={}", jobId, items.size(), issues.size());
    }

    /**
     * Các loại lỗi AI khi trích đề:
     * <ul>
     * <li>RATE_LIMITED: hẹn chạy lại; hết hạn mức ngày thì chờ tới mốc reset.</li>
     * <li>SAFETY_BLOCKED: bỏ kết quả.</li>
     * <li>INVALID_JSON, TIMEOUT, UPSTREAM_ERROR: failed, Admin bấm "Xử lý lại".</li>
     * </ul>
     */
    private void onExtractionError(UUID jobId, AiCallException e) {
        switch (e.kind()) {
            case RATE_LIMITED -> {
                String code = e.dailyQuotaExhausted() ? "AI_QUOTA_EXHAUSTED" : "AI_RATE_LIMITED";
                previews.defer(jobId, code, retry.retryAt(e,
                        Duration.ofMillis(settings.requiredInt(RATE_LIMIT_DELAY_MS))));
                log.warn("Writing import deferred: job={}, reason={}", jobId, code);
            }
            case SAFETY_BLOCKED -> previews.failed(jobId, "EXTRACTION_BLOCKED", List.of(), clock.now());
            default -> previews.failed(jobId, "EXTRACTION_FAILED", List.of(), clock.now());
        }
    }

    /**
     * Kiểm sau khi nhận output:
     * <ul>
     * <li>xếp theo {@code order};</li>
     * <li>bỏ đề có prompt_text rỗng và ghi cảnh báo;</li>
     * <li>cắt bớt nếu vượt {@code import.writing_max_prompts}.</li>
     * </ul>
     * Khoảng số từ, topic, level, loại bài được kiểm theo luật chung ở bước sau, thành lỗi theo thẻ.
     */
    static List<WritingImportItem> toItems(List<ExtractedPrompt> extracted, int maxPrompts, List<Issue> issues) {
        List<ExtractedPrompt> ordered = extracted.stream()
                .sorted(Comparator.comparing((ExtractedPrompt p) -> p.order() == null ? Integer.MAX_VALUE : p.order()))
                .toList();
        List<WritingImportItem> items = new ArrayList<>();
        int empty = 0;
        for (ExtractedPrompt p : ordered) {
            if (p.promptText() == null || p.promptText().isBlank()) {
                empty++;
                continue;
            }
            items.add(new WritingImportItem(p.promptText().strip(), p.scoringNote() == null ? "" : p.scoringNote().strip(),
                    "file".equals(p.scoringNoteSource()) ? WritingImportItem.NOTE_FROM_FILE : WritingImportItem.NOTE_BY_AI,
                    p.minWords(), p.maxWords(), p.topic() == null ? "" : p.topic().strip(),
                    p.cefrLevel() == null ? "" : p.cefrLevel().strip(), p.taskType() == null ? "" : p.taskType().strip(),
                    List.of()));
        }
        if (empty > 0) {
            issues.add(new Issue(null, "text", "PROMPT_TEXT_EMPTY", empty + " extracted prompt(s) had no text and were skipped"));
        }
        if (items.size() > maxPrompts) {
            issues.add(new Issue(null, "text", "TOO_MANY_PROMPTS", "The file has " + items.size()
                    + " prompts; only the first " + maxPrompts + " were kept"));
            return new ArrayList<>(items.subList(0, maxPrompts));
        }
        return items;
    }

    private List<Issue> ruleIssues(int index, WritingImportItem item, List<String> topics) {
        List<FieldIssue> found = writing.check(toNewPrompt(null, item, null), topics);
        return found.stream().map(f -> new Issue(index, f.field(), f.code(), null)).toList();
    }

    /**
     * Tính embedding + cảnh báo trùng cho mọi thẻ. Lỗi AI ở bước này không làm hỏng bản xem trước: ghi cảnh báo
     * DUPLICATE_CHECK_UNAVAILABLE, Admin "Xử lý lại" từng thẻ sau; embedding còn thiếu sẽ tính khi Lưu.
     */
    private List<WritingImportItem> withDuplicates(List<WritingImportItem> items, List<StoredEmbedding> embeddings,
            List<Issue> issues) {
        ImportCheck check;
        try {
            check = duplicates.checkImportWithEmbeddings(items.stream()
                    .map(WritingImportJobService::toCheck).toList());
        } catch (AiCallException e) {
            issues.add(new Issue(null, "text", CHECK_UNAVAILABLE,
                    "Duplicate check is unavailable (" + e.kind() + "); recheck each prompt later"));
            items.forEach(i -> embeddings.add(null));
            return items;
        }
        List<WritingImportItem> out = new ArrayList<>(items);
        for (int i = 0; i < items.size(); i++) {
            embeddings.add(new StoredEmbedding(items.get(i).text(), check.embeddings().get(i), check.model()));
        }
        for (DuplicateWarning w : check.warnings()) {
            int i = w.promptIndex();
            out.set(i, items.get(i).withDuplicates(w.existing().stream()
                    .map(e -> new Duplicate(e.questionId(), e.similarity())).toList()));
        }
        issues.addAll(inFileIssues(out, embeddings));
        return out;
    }

    /** Cảnh báo trùng trong tệp, tính từ embedding đã có; thẻ chưa có embedding cho đúng chữ hiện tại thì bỏ qua. */
    private List<Issue> inFileIssues(List<WritingImportItem> items, List<StoredEmbedding> embeddings) {
        List<EmbeddedPrompt> embedded = new ArrayList<>();
        for (int i = 0; i < items.size(); i++) {
            WritingImportItem item = items.get(i);
            StoredEmbedding e = embeddings.get(i);
            boolean usable = matches(e, item);
            embedded.add(new EmbeddedPrompt(toCheck(item), usable ? e.vector() : null, usable ? e.model() : null));
        }
        List<Issue> issues = new ArrayList<>();
        duplicates.duplicatesInFile(embedded).forEach((i, others) -> others.forEach(d -> issues.add(new Issue(i, "text",
                IN_FILE, "Similar to prompt #" + (d.otherIndex() + 1) + " in this file (similarity "
                        + String.format(Locale.ROOT, "%.2f", d.similarity()) + ")"))));
        return issues;
    }

    private static boolean matches(StoredEmbedding e, WritingImportItem item) {
        return e != null && e.vector() != null && item.text().equals(e.text());
    }

    private static boolean matches(StoredEmbedding e, WritingImportItem item, String model) {
        return matches(e, item) && model.equals(e.model());
    }

    private static FindDuplicateWritingPromptsUseCase.NewPrompt toCheck(WritingImportItem item) {
        return new FindDuplicateWritingPromptsUseCase.NewPrompt(item.text(), item.topic(), item.cefrLevel());
    }

    @Override
    public int processQueued(int limit) {
        List<UUID> queued = jobs.queued(KIND, limit);
        queued.forEach(this::process);
        return queued.size();
    }

    // ------------------------------------------------------------------ sửa bản xem trước

    @Override
    public WritingJobView updatePreview(UUID adminId, UUID jobId, List<WritingImportItem> items) {
        requirePreviewReady(jobId);
        List<String> topics = writing.topics();
        tx.inTransaction(() -> {
            // Đọc dưới khoá: embedding và cảnh báo lấy từ đúng bản đang bị thay
            WritingPreview before = lock(jobId).preview();
            replace(jobId, edited(before, items, topics));
            audit.record(adminId, "import.update_preview", TARGET, jobId.toString(), Map.of("items", items.size()));
            return null;
        });
        return get(jobId);
    }

    private WritingPreview edited(WritingPreview before, List<WritingImportItem> items, List<String> topics) {
        List<WritingImportItem> next = new ArrayList<>();
        List<StoredEmbedding> embeddings = new ArrayList<>();
        // Cảnh báo của cả tệp không phụ thuộc thẻ nào nên giữ nguyên
        List<Issue> issues = new ArrayList<>(before.issues().stream().filter(i -> i.itemIndex() == null).toList());
        for (int i = 0; i < items.size(); i++) {
            WritingImportItem item = normalize(items.get(i));
            // Giữ embedding + cảnh báo trùng của thẻ có cùng chữ (thẻ có thể đổi vị trí khi Admin xoá thẻ khác)
            int same = indexOfText(before, item.text());
            if (same >= 0) {
                next.add(item.withDuplicates(before.items().get(same).duplicates()));
                embeddings.add(same < before.embeddings().size() ? before.embeddings().get(same) : null);
            } else {
                next.add(item.withDuplicates(List.of()));
                embeddings.add(null);
            }
            issues.addAll(ruleIssues(i, next.get(i), topics));
        }
        // Tính lại theo vị trí mới; cặp có thẻ bị xoá hoặc đổi chữ tự mất
        issues.addAll(inFileIssues(next, embeddings));
        return new WritingPreview(next, before.originals(), embeddings, issues, List.of());
    }

    @Override
    public WritingJobView recheck(UUID adminId, UUID jobId, int itemIndex) {
        requirePreviewReady(jobId);
        Snapshot read = snapshot(jobId);
        WritingPreview before = read.preview();
        if (itemIndex < 0 || itemIndex >= before.items().size()) {
            throw new ValidationFailedException("VALIDATION_FAILED", "itemIndex is out of range",
                    List.of(Map.of("field", "itemIndex", "code", "OUT_OF_RANGE")));
        }
        WritingImportItem item = before.items().get(itemIndex);
        ImportCheck check;
        try {
            check = duplicates.recheck(toCheck(item));
        } catch (AiCallException e) {
            throw new ServiceUnavailableException("EMBEDDING_UNAVAILABLE", "Embedding service is unavailable", null);
        }
        List<Duplicate> found = check.warnings().isEmpty() ? List.of() : check.warnings().getFirst().existing().stream()
                .map(e -> new Duplicate(e.questionId(), e.similarity())).toList();
        List<WritingImportItem> items = new ArrayList<>(before.items());
        items.set(itemIndex, item.withDuplicates(found));
        List<StoredEmbedding> embeddings = new ArrayList<>(padded(before.embeddings(), items.size()));
        embeddings.set(itemIndex, new StoredEmbedding(item.text(), check.embeddings().getFirst(), check.model()));
        // Trùng trong tệp tính lại cho mọi thẻ (cả thẻ trỏ tới thẻ này). Cảnh báo "không kiểm trùng được" của cả tệp
        // chỉ hết khi mọi thẻ đã có embedding của model đang dùng (đổi model giữa chừng thì vector cũ không so được).
        boolean allChecked = IntStream.range(0, items.size())
                .allMatch(i -> matches(embeddings.get(i), items.get(i), check.model()));
        List<Issue> issues = new ArrayList<>(before.issues().stream()
                .filter(i -> !IN_FILE.equals(i.code()) && !(allChecked && CHECK_UNAVAILABLE.equals(i.code())))
                .toList());
        issues.addAll(inFileIssues(items, embeddings));
        WritingPreview after = new WritingPreview(items, before.originals(), embeddings, issues, List.of());
        tx.inTransaction(() -> {
            requireUnchanged(lock(jobId), read);
            replace(jobId, after);
            audit.record(adminId, "import.reprocess", TARGET, jobId.toString(), Map.of("itemIndex", itemIndex,
                    "duplicates", found.size()));
            return null;
        });
        return get(jobId);
    }

    // ------------------------------------------------------------------ lưu

    @Override
    public SaveResult save(UUID adminId, UUID jobId) {
        StoredJob job = requirePreviewReady(jobId);
        Snapshot read = snapshot(jobId);
        WritingPreview preview = read.preview();
        if (preview.items().isEmpty()) {
            throw new ValidationFailedException("VALIDATION_FAILED", "There is no prompt to save", null);
        }
        List<String> topics = writing.topics();
        List<Map<String, Object>> errors = new ArrayList<>();
        for (int i = 0; i < preview.items().size(); i++) {
            for (Issue issue : ruleIssues(i, preview.items().get(i), topics)) {
                errors.add(Map.of("itemIndex", i, "field", issue.field(), "code", issue.code()));
            }
        }
        if (!errors.isEmpty()) {
            throw new ValidationFailedException("VALIDATION_FAILED", "Some prompts are invalid", errors);
        }
        // Embedding trước transaction (gọi mạng); dùng lại vector lúc kiểm trùng nếu chữ và model không đổi (BR-14)
        String model = settings.requiredString(EMBEDDING_MODEL);
        List<StoredEmbedding> stored = padded(preview.embeddings(), preview.items().size());
        List<EmbedWritingPromptUseCase.PromptEmbedding> vectors = new ArrayList<>();
        for (int i = 0; i < preview.items().size(); i++) {
            WritingImportItem item = preview.items().get(i);
            StoredEmbedding e = stored.get(i);
            if (matches(e, item, model)) {
                vectors.add(new EmbedWritingPromptUseCase.PromptEmbedding(e.vector(), e.model()));
                continue;
            }
            try {
                vectors.add(embedding.embedForStorage(item.text()));
            } catch (AiCallException ex) {
                throw new ServiceUnavailableException("EMBEDDING_UNAVAILABLE", "Embedding service is unavailable", null);
            }
        }
        List<UUID> itemIds = new ArrayList<>();
        tx.inTransaction(() -> {
            // Gọi embedding có thể mất vài giây: bản xem trước bị sửa trong lúc đó thì không lưu bản cũ đè lên
            requireUnchanged(lock(jobId), read);
            for (int i = 0; i < preview.items().size(); i++) {
                UUID id = ids.newId();
                writing.create(toNewPrompt(id, preview.items().get(i), adminId), vectors.get(i).vector(),
                        vectors.get(i).model());
                itemIds.add(id);
            }
            WritingPreview saved = new WritingPreview(preview.items(), preview.originals(), preview.embeddings(),
                    preview.issues(), itemIds);
            if (!previews.markSaved(jobId, saved, clock.now())) {
                throw notEditable(jobId);
            }
            Map<String, Object> detail = new LinkedHashMap<>();
            detail.put("items", itemIds.size());
            detail.put("duplicatesFlagged", preview.items().stream().filter(i -> !i.duplicates().isEmpty()).count());
            audit.record(adminId, "import_job.save", TARGET, jobId.toString(), detail);
            return null;
        });
        log.info("Writing import saved: job={}, items={}, file={}", jobId, itemIds.size(), job.file() == null ? null
                : job.file().bytes() + " bytes");
        return new SaveResult(jobId, itemIds);
    }

    // ------------------------------------------------------------------ tiện ích

    private static NewPrompt toNewPrompt(UUID id, WritingImportItem i, UUID adminId) {
        return new NewPrompt(id, i.text(), i.questionType(), i.topic(), i.cefrLevel(), i.minWords(), i.maxWords(),
                i.scoringNote(), adminId);
    }

    private static WritingImportItem normalize(WritingImportItem i) {
        return new WritingImportItem(strip(i.text()), strip(i.scoringNote()),
                WritingImportItem.NOTE_FROM_FILE.equals(i.noteSource()) ? WritingImportItem.NOTE_FROM_FILE
                        : WritingImportItem.NOTE_BY_AI,
                i.minWords(), i.maxWords(), strip(i.topic()), strip(i.cefrLevel()), strip(i.questionType()), List.of());
    }

    private static String strip(String s) {
        return s == null ? "" : s.strip();
    }

    private static int indexOfText(WritingPreview preview, String text) {
        for (int i = 0; i < preview.items().size(); i++) {
            if (preview.items().get(i).text().equals(text)) {
                return i;
            }
        }
        return -1;
    }

    private static List<StoredEmbedding> padded(List<StoredEmbedding> embeddings, int size) {
        List<StoredEmbedding> out = new ArrayList<>(embeddings == null ? List.of() : embeddings);
        while (out.size() < size) {
            out.add(null);
        }
        return out.subList(0, size);
    }

    private Snapshot snapshot(UUID jobId) {
        return previews.snapshot(jobId).orElseThrow(() -> notEditable(jobId));
    }

    private Snapshot lock(UUID jobId) {
        return previews.lockPreviewReady(jobId).orElseThrow(() -> notEditable(jobId));
    }

    /** Job không còn preview_ready thì 409, transaction rollback: không báo thành công cho bản sửa không được ghi. */
    private void replace(UUID jobId, WritingPreview preview) {
        if (!previews.replace(jobId, preview)) {
            throw notEditable(jobId);
        }
    }

    private static void requireUnchanged(Snapshot now, Snapshot read) {
        if (!now.version().equals(read.version())) {
            throw new ConflictException("IMPORT_PREVIEW_CHANGED",
                    "The preview was edited while this request was running; reload it and try again", null);
        }
    }

    private static WritingPreview emptyPreview() {
        return new WritingPreview(List.of(), List.of(), List.of(), List.of(), List.of());
    }

    private StoredJob load(UUID jobId) {
        return jobs.find(jobId).filter(j -> KIND.equals(j.kind()))
                .orElseThrow(() -> new NotFoundException("IMPORT_NOT_FOUND", "Import job not found", null));
    }

    private StoredJob requirePreviewReady(UUID jobId) {
        StoredJob job = load(jobId);
        if (!"preview_ready".equals(job.status())) {
            throw notEditable(jobId, job.status());
        }
        return job;
    }

    private ConflictException notEditable(UUID jobId) {
        return notEditable(jobId, jobs.find(jobId).map(StoredJob::status).orElse("unknown"));
    }

    private static ConflictException notEditable(UUID jobId, String status) {
        return new ConflictException("IMPORT_NOT_EDITABLE", "Only preview_ready imports can be edited or saved",
                Map.of("status", status));
    }
}
