package com.pela.admin.application.port.in;

import java.util.UUID;

/** Xử lý nền một import_job queued theo loại (listening_csv, roadmap_csv). */
public interface ProcessImportJobUseCase {

    void process(UUID jobId);

    /** Nhận tối đa {@code limit} job queued mỗi loại; trả số job đã xử lý. */
    int processQueued(int limit);
}
