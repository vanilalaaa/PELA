package com.pela.admin.adapter.out.persistence;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.admin.application.port.out.RoadmapImportJobPort;
import com.pela.roadmap.application.port.in.RoadmapDrafts.Issue;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcRoadmapImportJobAdapter implements RoadmapImportJobPort {

    private static final ObjectMapper JSON = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    private final JdbcTemplate jdbc;

    public JdbcRoadmapImportJobAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<RoadmapPreview> preview(UUID jobId) {
        return jdbc.query("SELECT preview::text FROM import_job WHERE job_id = ? AND kind = 'roadmap_csv'",
                (rs, i) -> rs.getString(1) == null ? new RoadmapPreview(List.of(), List.of(), List.of())
                        : read(rs.getString(1)), jobId).stream().findFirst();
    }

    @Override
    public void previewReady(UUID jobId, RoadmapPreview preview, Instant at) {
        jdbc.update("""
                UPDATE import_job SET status = 'preview_ready', preview = ?::jsonb, warnings = ?::jsonb, error = NULL,
                    finished_at = ?
                WHERE job_id = ? AND status = 'processing'
                """, write(preview), write(preview.issues()), Timestamp.from(at), jobId);
    }

    @Override
    public void failed(UUID jobId, String error, List<Issue> issues, Instant at) {
        jdbc.update("""
                UPDATE import_job SET status = 'failed', error = ?, preview = ?::jsonb, warnings = ?::jsonb,
                    finished_at = ?
                WHERE job_id = ? AND status = 'processing'
                """, error, write(new RoadmapPreview(List.of(), issues, List.of())), write(issues), Timestamp.from(at),
                jobId);
    }

    @Override
    public boolean replace(UUID jobId, RoadmapPreview preview) {
        return jdbc.update("""
                UPDATE import_job SET preview = ?::jsonb, warnings = ?::jsonb
                WHERE job_id = ? AND status = 'preview_ready'
                """, write(preview), write(preview.issues()), jobId) > 0;
    }

    @Override
    public boolean markSaved(UUID jobId, RoadmapPreview preview, Instant at) {
        return jdbc.update("""
                UPDATE import_job SET status = 'saved', preview = ?::jsonb, finished_at = ?
                WHERE job_id = ? AND status = 'preview_ready'
                """, write(preview), Timestamp.from(at), jobId) > 0;
    }

    private static RoadmapPreview read(String json) {
        try {
            RoadmapPreview p = JSON.readValue(json, RoadmapPreview.class);
            return new RoadmapPreview(p.topics() == null ? List.of() : p.topics(),
                    p.issues() == null ? List.of() : p.issues(),
                    p.savedTopicIds() == null ? List.of() : p.savedTopicIds());
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Corrupt roadmap preview", e);
        }
    }

    private static String write(Object value) {
        try {
            return JSON.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }
}
