package com.pela.admin.application.usecase;

import com.pela.admin.application.port.in.RoadmapImportJobUseCase;
import com.pela.admin.application.port.out.ImportJobPort;
import com.pela.admin.application.port.out.ImportJobPort.SourceFile;
import com.pela.admin.application.port.out.ImportJobPort.StoredJob;
import com.pela.admin.application.port.out.ImportTriggerPort;
import com.pela.admin.application.port.out.RoadmapImportJobPort;
import com.pela.admin.application.port.out.RoadmapImportJobPort.RoadmapPreview;
import com.pela.roadmap.application.port.in.RoadmapDrafts.Issue;
import com.pela.roadmap.application.port.in.RoadmapDrafts.Parsed;
import com.pela.roadmap.application.port.in.RoadmapDrafts.TopicDraft;
import com.pela.roadmap.application.port.in.RoadmapImportUseCase;
import com.pela.shared.application.port.out.AdminAuditPort;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.StoragePort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class RoadmapImportJobService implements RoadmapImportJobUseCase {

    private static final Logger log = LoggerFactory.getLogger(RoadmapImportJobService.class);
    static final String MAX_CSV_MB = "import.max_csv_mb";
    static final Set<String> CSV_TYPES = Set.of("text/csv", "application/csv", "application/vnd.ms-excel",
            "text/plain", "application/octet-stream");

    private final ImportJobPort jobs;
    private final RoadmapImportJobPort previews;
    private final ImportTriggerPort trigger;
    private final RoadmapImportUseCase roadmap;
    private final StoragePort storage;
    private final AdminAuditPort audit;
    private final TransactionPort tx;
    private final SettingsPort settings;
    private final IdGeneratorPort ids;
    private final ClockPort clock;

    public RoadmapImportJobService(ImportJobPort jobs, RoadmapImportJobPort previews, ImportTriggerPort trigger,
            RoadmapImportUseCase roadmap, StoragePort storage, AdminAuditPort audit, TransactionPort tx,
            SettingsPort settings, IdGeneratorPort ids, ClockPort clock) {
        this.jobs = jobs;
        this.previews = previews;
        this.trigger = trigger;
        this.roadmap = roadmap;
        this.storage = storage;
        this.audit = audit;
        this.tx = tx;
        this.settings = settings;
        this.ids = ids;
        this.clock = clock;
    }

    @Override
    public RoadmapJobView upload(UUID adminId, String filename, String contentType, byte[] content) {
        String name = filename == null ? "" : filename.strip();
        String type = contentType == null ? "" : contentType.split(";")[0].strip().toLowerCase(Locale.ROOT);
        if (!name.toLowerCase(Locale.ROOT).endsWith(".csv") || (!type.isEmpty() && !CSV_TYPES.contains(type))) {
            throw new ValidationFailedException("UNSUPPORTED_FILE_TYPE", "Roadmap imports accept CSV files only", null);
        }
        byte[] bytes = content == null ? new byte[0] : content;
        long maxBytes = (long) settings.requiredInt(MAX_CSV_MB) * 1024 * 1024;
        if (bytes.length == 0) {
            throw new ValidationFailedException("FILE_EMPTY", "File is empty", null);
        }
        if (bytes.length > maxBytes) {
            throw new ValidationFailedException("FILE_TOO_LARGE", "File exceeds the size limit",
                    Map.of("maxBytes", maxBytes, "bytes", bytes.length));
        }
        UUID jobId = ids.newId();
        String path = "jobs/" + jobId + "/source.csv";
        storage.upload(StoragePort.IMPORTS_BUCKET, path, bytes, "text/csv");
        jobs.insert(jobId, KIND, new SourceFile(path, bytes.length, name), adminId, clock.now());
        trigger.processSoon(jobId);
        return get(jobId);
    }

    @Override
    public RoadmapJobView get(UUID jobId) {
        return view(load(jobId));
    }

    @Override
    public void process(UUID jobId) {
        StoredJob job = jobs.find(jobId).orElse(null);
        if (job == null || !KIND.equals(job.kind()) || !jobs.claim(jobId)) {
            return;
        }
        try {
            byte[] bytes = storage.download(StoragePort.IMPORTS_BUCKET, job.file().path());
            String csv;
            try {
                csv = StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                        .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString();
            } catch (CharacterCodingException e) {
                previews.failed(jobId, "File is not valid UTF-8", List.of(), clock.now());
                return;
            }
            Parsed parsed = roadmap.parseCsv(csv);
            if (!parsed.headerValid()) {
                previews.failed(jobId, "File does not match the roadmap template", parsed.issues(), clock.now());
                return;
            }
            if (parsed.topics().isEmpty()) {
                previews.failed(jobId, "File has no valid rows", parsed.issues(), clock.now());
                return;
            }
            previews.previewReady(jobId, new RoadmapPreview(parsed.topics(), parsed.issues(), List.of()), clock.now());
        } catch (RuntimeException e) {
            log.warn("Roadmap import failed: job={}, {}", jobId, e.getClass().getSimpleName());
            previews.failed(jobId, "Processing failed", List.of(), clock.now());
        }
    }

    @Override
    public int processQueued(int limit) {
        List<UUID> queued = jobs.queued(KIND, limit);
        queued.forEach(this::process);
        return queued.size();
    }

    @Override
    public RoadmapJobView updatePreview(UUID adminId, UUID jobId, List<TopicDraft> topics) {
        requirePreviewReady(jobId);
        List<Issue> issues = roadmap.validate(topics);
        RoadmapPreview preview = new RoadmapPreview(topics == null ? List.of() : topics, issues, List.of());
        tx.inTransaction(() -> {
            if (!previews.replace(jobId, preview)) {
                throw notEditable();
            }
            audit.record(adminId, "import.update_preview", "import_job", jobId.toString(),
                    Map.of("topics", preview.topics().size(), "errors", issues.stream().filter(Issue::blocking).count()));
            return null;
        });
        return get(jobId);
    }

    @Override
    public RoadmapJobView save(UUID adminId, UUID jobId) {
        requirePreviewReady(jobId);
        RoadmapPreview current = previews.preview(jobId).orElseThrow();
        List<Issue> issues = roadmap.validate(current.topics());
        if (issues.stream().anyMatch(Issue::blocking)) {
            previews.replace(jobId, new RoadmapPreview(current.topics(), issues, List.of()));
            throw new ValidationFailedException("PREVIEW_HAS_ERRORS", "Fix all errors before saving",
                    Map.of("errors", issues.stream().filter(Issue::blocking).count()));
        }
        tx.inTransaction(() -> {
            List<UUID> topicIds = roadmap.saveDrafts(current.topics());
            if (!previews.markSaved(jobId, new RoadmapPreview(current.topics(), issues, topicIds), clock.now())) {
                throw notEditable();
            }
            audit.record(adminId, "roadmap.import_save", "import_job", jobId.toString(), Map.of(
                    "before", Map.of("status", "preview_ready"),
                    "after", Map.of("status", "saved", "topicIds", topicIds)));
            return null;
        });
        return get(jobId);
    }

    private StoredJob load(UUID jobId) {
        return jobs.find(jobId).filter(j -> KIND.equals(j.kind()))
                .orElseThrow(() -> new NotFoundException("IMPORT_NOT_FOUND", "Import job not found", null));
    }

    private void requirePreviewReady(UUID jobId) {
        if (!load(jobId).status().equals("preview_ready")) {
            throw notEditable();
        }
    }

    private RoadmapJobView view(StoredJob job) {
        RoadmapPreview p = previews.preview(job.jobId()).orElse(new RoadmapPreview(List.of(), List.of(), List.of()));
        List<Issue> issues = p.issues();
        boolean canSave = job.status().equals("preview_ready") && !p.topics().isEmpty()
                && issues.stream().noneMatch(Issue::blocking);
        return new RoadmapJobView(job.jobId(), job.status(), job.attempts(), job.error(), job.createdAt(),
                job.finishedAt(), p.topics(), issues, canSave, p.savedTopicIds());
    }

    private static ConflictException notEditable() {
        return new ConflictException("IMPORT_NOT_EDITABLE", "Import job is not in preview_ready status", null);
    }
}
