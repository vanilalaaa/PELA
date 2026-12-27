package com.pela.admin.application.usecase;

import com.pela.admin.application.port.in.ListeningImportJobUseCase;
import com.pela.admin.application.port.in.ProcessImportJobUseCase;
import com.pela.admin.application.port.in.RoadmapImportJobUseCase;
import com.pela.admin.application.port.in.WritingImportJobUseCase;
import com.pela.admin.application.port.out.ImportJobPort;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** Chuyển job queued tới bộ xử lý đúng loại (listening_csv, roadmap_csv, writing_file). */
@Service
public class ImportJobDispatchService implements ProcessImportJobUseCase {

    private final ImportJobPort jobs;
    private final ListeningImportJobUseCase listening;
    private final RoadmapImportJobUseCase roadmap;
    private final WritingImportJobUseCase writing;

    public ImportJobDispatchService(ImportJobPort jobs, ListeningImportJobUseCase listening,
            RoadmapImportJobUseCase roadmap, WritingImportJobUseCase writing) {
        this.jobs = jobs;
        this.listening = listening;
        this.roadmap = roadmap;
        this.writing = writing;
    }

    @Override
    public void process(UUID jobId) {
        jobs.find(jobId).ifPresent(job -> {
            if (ListeningImportJobUseCase.KIND.equals(job.kind())) {
                listening.process(jobId);
            } else if (RoadmapImportJobUseCase.KIND.equals(job.kind())) {
                roadmap.process(jobId);
            } else if (WritingImportJobUseCase.KIND.equals(job.kind())) {
                writing.process(jobId);
            }
        });
    }

    @Override
    public int processQueued(int limit) {
        return listening.processQueued(limit) + roadmap.processQueued(limit) + writing.processQueued(limit);
    }
}
