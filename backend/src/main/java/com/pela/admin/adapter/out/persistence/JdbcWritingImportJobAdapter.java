package com.pela.admin.adapter.out.persistence;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.admin.application.port.out.WritingImportJobPort;
import com.pela.admin.domain.WritingImportItem;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** import_job kind = writing_file: preview = {items, originals, embeddings, issues, savedItemIds}, warnings = issues. */
@Component
public class JdbcWritingImportJobAdapter implements WritingImportJobPort {

    private static final ObjectMapper JSON = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    private final JdbcTemplate jdbc;

    public JdbcWritingImportJobAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<Snapshot> snapshot(UUID jobId) {
        return select("", jobId);
    }

    @Override
    public Optional<Snapshot> lockPreviewReady(UUID jobId) {
        return select(" AND status = 'preview_ready' FOR UPDATE", jobId);
    }

    private Optional<Snapshot> select(String suffix, UUID jobId) {
        return jdbc.query("""
                SELECT preview::text, warnings::text, md5(concat(preview::text, '|', warnings::text))
                FROM import_job WHERE job_id = ? AND kind = 'writing_file'""" + suffix,
                (rs, i) -> new Snapshot(read(rs.getString(1), rs.getString(2)), rs.getString(3)), jobId)
                .stream().findFirst();
    }

    @Override
    public void previewReady(UUID jobId, WritingPreview preview, Instant at) {
        jdbc.update("""
                UPDATE import_job SET status = 'preview_ready', preview = ?::jsonb, warnings = ?::jsonb, error = NULL,
                    retry_at = NULL, finished_at = ?
                WHERE job_id = ? AND status = 'processing'
                """, write(preview), write(preview.issues()), Timestamp.from(at), jobId);
    }

    @Override
    public void failed(UUID jobId, String error, List<WritingImportItem.Issue> issues, Instant at) {
        jdbc.update("""
                UPDATE import_job SET status = 'failed', error = ?, preview = NULL, warnings = ?::jsonb, retry_at = NULL,
                    finished_at = ?
                WHERE job_id = ? AND status = 'processing'
                """, error, write(issues), Timestamp.from(at), jobId);
    }

    @Override
    public void defer(UUID jobId, String error, Instant retryAt) {
        jdbc.update("""
                UPDATE import_job SET status = 'queued', error = ?, retry_at = ?
                WHERE job_id = ? AND status = 'processing'
                """, error, Timestamp.from(retryAt), jobId);
    }

    @Override
    public boolean replace(UUID jobId, WritingPreview preview) {
        return jdbc.update("""
                UPDATE import_job SET preview = ?::jsonb, warnings = ?::jsonb
                WHERE job_id = ? AND status = 'preview_ready'
                """, write(preview), write(preview.issues()), jobId) > 0;
    }

    @Override
    public boolean markSaved(UUID jobId, WritingPreview preview, Instant at) {
        return jdbc.update("""
                UPDATE import_job SET status = 'saved', preview = ?::jsonb, finished_at = ?
                WHERE job_id = ? AND status = 'preview_ready'
                """, write(preview), Timestamp.from(at), jobId) > 0;
    }

    private static WritingPreview read(String preview, String warnings) {
        try {
            List<WritingImportItem.Issue> issues = warnings == null ? List.of()
                    : List.of(JSON.readValue(warnings, WritingImportItem.Issue[].class));
            if (preview == null) {
                return new WritingPreview(List.of(), List.of(), List.of(), issues, List.of());
            }
            WritingPreview p = JSON.readValue(preview, WritingPreview.class);
            return new WritingPreview(orEmpty(p.items()), orEmpty(p.originals()), orEmpty(p.embeddings()), issues,
                    orEmpty(p.savedItemIds()));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Corrupt writing import preview", e);
        }
    }

    private static <T> List<T> orEmpty(List<T> list) {
        return list == null ? List.of() : list;
    }

    private static String write(Object value) {
        try {
            return JSON.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }
}
