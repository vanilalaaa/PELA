package com.pela.admin.application.usecase;

import com.pela.admin.application.port.in.ListeningImportJobUseCase;
import com.pela.admin.application.port.in.ProcessImportJobUseCase;
import com.pela.admin.application.port.out.ImportJobPort;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** Chuyển job queued tới bộ xử lý đúng loại; loại chưa hỗ trợ (writing_file, P15) thì để nguyên. */
@Service
public class ImportJobDispatchService implements ProcessImportJobUseCase {

    private final ImportJobPort jobs;
    private final ListeningImportJobUseCase listening;

    public ImportJobDispatchService(ImportJobPort jobs, ListeningImportJobUseCase listening) {
        this.jobs = jobs;
        this.listening = listening;
    }

    @Override
    public void process(UUID jobId) {
        jobs.find(jobId).ifPresent(job -> {
            if (ListeningImportJobUseCase.KIND.equals(job.kind())) {
                listening.process(jobId);
            }
        });
    }

    @Override
    public int processQueued(int limit) {
        return listening.processQueued(limit);
    }
}
