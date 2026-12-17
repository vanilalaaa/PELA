package com.pela.admin.application.port.in;

import com.pela.roadmap.application.port.in.RoadmapDrafts.Issue;
import com.pela.roadmap.application.port.in.RoadmapDrafts.TopicDraft;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * UC-18 nhập lộ trình từ CSV (import_job.kind = roadmap_csv): tải file → xử lý nền → preview_ready → Admin sửa
 * preview → lưu thành Topic nháp (BR-34, BR-35). Lưu bị chặn khi còn lỗi (severity error).
 */
public interface RoadmapImportJobUseCase {

    String KIND = "roadmap_csv";

    record RoadmapJobView(UUID jobId, String status, int attempts, String error, Instant createdAt,
            Instant finishedAt, List<TopicDraft> topics, List<Issue> issues, boolean canSave,
            List<UUID> savedTopicIds) {
    }

    RoadmapJobView upload(UUID adminId, String filename, String contentType, byte[] content);

    RoadmapJobView get(UUID jobId);

    void process(UUID jobId);

    int processQueued(int limit);

    RoadmapJobView updatePreview(UUID adminId, UUID jobId, List<TopicDraft> topics);

    RoadmapJobView save(UUID adminId, UUID jobId);
}
