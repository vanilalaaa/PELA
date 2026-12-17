package com.pela.admin.application.port.out;

import com.pela.roadmap.application.port.in.RoadmapDrafts.Issue;
import com.pela.roadmap.application.port.in.RoadmapDrafts.TopicDraft;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** import_job kind = roadmap_csv: preview = {topics, issues, savedTopicIds}, warnings = issues. */
public interface RoadmapImportJobPort {

    record RoadmapPreview(List<TopicDraft> topics, List<Issue> issues, List<UUID> savedTopicIds) {
    }

    Optional<RoadmapPreview> preview(UUID jobId);

    /** processing → preview_ready. */
    void previewReady(UUID jobId, RoadmapPreview preview, Instant at);

    /** processing → failed. */
    void failed(UUID jobId, String error, List<Issue> issues, Instant at);

    /** Chỉ khi job đang preview_ready. */
    boolean replace(UUID jobId, RoadmapPreview preview);

    /** preview_ready → saved. */
    boolean markSaved(UUID jobId, RoadmapPreview preview, Instant at);
}
