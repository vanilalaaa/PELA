package com.pela.admin.application.usecase;

import com.pela.admin.application.port.in.ImportJobAdminUseCase;
import com.pela.admin.application.port.out.ImportJobPort;
import com.pela.admin.application.port.out.ImportJobPort.StoredJob;
import com.pela.admin.application.port.out.ImportTriggerPort;
import com.pela.shared.application.port.out.AdminAuditPort;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.application.usecase.AdminInputs;
import com.pela.shared.domain.Paging;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class ImportJobAdminService implements ImportJobAdminUseCase {

    private static final String TARGET = "import_job";
    private static final Set<String> REPROCESSABLE = Set.of("failed", "preview_ready");

    private final ImportJobPort jobs;
    private final ImportTriggerPort trigger;
    private final AdminAuditPort audit;
    private final TransactionPort tx;
    private final ClockPort clock;
    private final ImportFileCleaner cleaner;

    public ImportJobAdminService(ImportJobPort jobs, ImportTriggerPort trigger, AdminAuditPort audit,
            TransactionPort tx, ClockPort clock, ImportFileCleaner cleaner) {
        this.cleaner = cleaner;
        this.jobs = jobs;
        this.trigger = trigger;
        this.audit = audit;
        this.tx = tx;
        this.clock = clock;
    }

    @Override
    public JobPage list(JobQuery q) {
        AdminInputs.requirePaging(q.page(), q.limit());
        if (q.kind() != null && !KINDS.contains(q.kind())) {
            throw AdminInputs.invalid("kind", "kind must be one of " + new TreeSet<>(KINDS));
        }
        List<String> statuses = q.statuses() == null ? List.of() : q.statuses();
        if (!STATUSES.containsAll(statuses)) {
            throw AdminInputs.invalid("status", "status must be one of " + new TreeSet<>(STATUSES));
        }
        var sort = AdminInputs.sort(q.sort(), Set.of("createdAt", "finishedAt"),
                new AdminInputs.Sort("createdAt", false));
        return new JobPage(jobs.page(q.kind(), statuses, sort.field(), sort.ascending(),
                Paging.offset(q.page(), q.limit()), q.limit()), q.page(), q.limit(), jobs.count(q.kind(), statuses));
    }

    @Override
    public JobStatus reprocess(UUID adminId, UUID jobId) {
        StoredJob before = load(jobId);
        JobStatus after = tx.inTransaction(() -> {
            if (!jobs.requeue(jobId)) {
                if (REPROCESSABLE.contains(before.status()) && jobs.isSourceDeleted(jobId)) {
                    throw new ConflictException("IMPORT_SOURCE_DELETED",
                            "The source file was deleted after its retention period; upload it again", null);
                }
                throw new ConflictException("IMPORT_NOT_REPROCESSABLE",
                        "Only failed or preview_ready imports can be reprocessed", Map.of("status", before.status()));
            }
            audit.record(adminId, "import.reprocess", TARGET, jobId.toString(), Map.of(
                    "before", Map.of("status", before.status()), "after", Map.of("status", "queued")));
            return view(load(jobId));
        });
        // Bản xem trước cũ bị bỏ: WAV nháp của nó cũng vậy (DI-9)
        cleaner.deleteDraftAudio(jobId);
        trigger.processSoon(jobId);
        return after;
    }

    @Override
    public JobStatus cancel(UUID adminId, UUID jobId) {
        StoredJob before = load(jobId);
        JobStatus after = tx.inTransaction(() -> {
            if (!jobs.cancel(jobId, clock.now())) {
                throw new ConflictException("IMPORT_NOT_CANCELLABLE", "Saved or cancelled imports cannot be cancelled",
                        Map.of("status", before.status()));
            }
            audit.record(adminId, "import.cancel", TARGET, jobId.toString(), Map.of(
                    "before", Map.of("status", before.status()), "after", Map.of("status", "cancelled")));
            return view(load(jobId));
        });
        // DI-9: audio nháp chưa lưu bị xoá cùng job nhập
        cleaner.deleteDraftAudio(jobId);
        return after;
    }

    private StoredJob load(UUID jobId) {
        return jobs.find(jobId).orElseThrow(() -> new NotFoundException("IMPORT_NOT_FOUND", "Import job not found",
                null));
    }

    private static JobStatus view(StoredJob j) {
        return new JobStatus(j.jobId(), j.kind(), j.status(), j.attempts(), j.finishedAt());
    }
}
