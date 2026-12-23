package com.pela.admin.adapter.out.persistence;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.admin.application.port.in.ImportJobAdminUseCase.JobSummary;
import com.pela.admin.application.port.out.ImportJobPort;
import com.pela.listening.application.port.in.ListeningDrafts.Issue;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** import_job: files = [{path, bytes, filename}], preview = {clips: [{clip, audio, savedClipId}]}, warnings = [Issue]. */
@Component
public class JdbcImportJobAdapter implements ImportJobPort {

    private static final ObjectMapper JSON = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    record Preview(List<StoredClip> clips) {
    }

    private final JdbcTemplate jdbc;

    public JdbcImportJobAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void insert(UUID jobId, String kind, SourceFile file, UUID createdBy, Instant createdAt) {
        jdbc.update("""
                INSERT INTO import_job (job_id, kind, files, total_bytes, status, created_by, created_at)
                VALUES (?, ?, ?::jsonb, ?, 'queued', ?, ?)
                """, jobId, kind, write(List.of(file)), file.bytes(), createdBy, Timestamp.from(createdAt));
    }

    @Override
    public boolean requeue(UUID jobId) {
        return jdbc.update("""
                UPDATE import_job SET status = 'queued', preview = NULL, warnings = NULL, error = NULL,
                    finished_at = NULL, retry_at = NULL, attempts = attempts + 1
                WHERE job_id = ? AND status IN ('failed', 'preview_ready') AND source_deleted_at IS NULL
                """, jobId) > 0;
    }

    @Override
    public boolean cancel(UUID jobId, Instant at) {
        return jdbc.update("""
                UPDATE import_job SET status = 'cancelled', finished_at = ?
                WHERE job_id = ? AND status IN ('queued', 'processing', 'transcript_ready', 'preview_ready', 'failed')
                """, java.sql.Timestamp.from(at), jobId) > 0;
    }

    private static final String AFTER_JOB = """
                  AND (CAST(? AS uuid) IS NULL OR (finished_at, job_id) >
                      (SELECT p.finished_at, p.job_id FROM import_job p WHERE p.job_id = ?))
                ORDER BY finished_at, job_id LIMIT ?
            """;

    @Override
    public List<StoredJob> sourcesToPurge(Instant finishedBefore, UUID afterJobId, int limit) {
        List<UUID> ids = jdbc.queryForList("""
                SELECT job_id FROM import_job
                WHERE source_deleted_at IS NULL AND status IN ('saved', 'failed', 'cancelled') AND finished_at < ?
                """ + AFTER_JOB, UUID.class, Timestamp.from(finishedBefore), afterJobId, afterJobId, limit);
        return ids.stream().map(this::find).flatMap(Optional::stream).toList();
    }

    @Override
    public boolean markSourceDeleted(UUID jobId, Instant at) {
        return jdbc.update("""
                UPDATE import_job SET source_deleted_at = ?
                WHERE job_id = ? AND source_deleted_at IS NULL AND status IN ('saved', 'failed', 'cancelled')
                """, Timestamp.from(at), jobId) > 0;
    }

    @Override
    public void unmarkSourceDeleted(UUID jobId) {
        jdbc.update("UPDATE import_job SET source_deleted_at = NULL WHERE job_id = ?", jobId);
    }

    @Override
    public List<UUID> draftAudioToPurge(Instant finishedBefore, UUID afterJobId, int limit) {
        return jdbc.queryForList("""
                SELECT job_id FROM import_job
                WHERE draft_audio_deleted_at IS NULL AND kind = 'listening_csv' AND status IN ('saved', 'cancelled')
                  AND finished_at < ?
                """ + AFTER_JOB, UUID.class, Timestamp.from(finishedBefore), afterJobId, afterJobId, limit);
    }

    @Override
    public void markDraftAudioDeleted(UUID jobId, Instant at) {
        jdbc.update("UPDATE import_job SET draft_audio_deleted_at = ? WHERE job_id = ?", Timestamp.from(at), jobId);
    }

    @Override
    public boolean isSourceDeleted(UUID jobId) {
        return !jdbc.queryForList("SELECT 1 FROM import_job WHERE job_id = ? AND source_deleted_at IS NOT NULL",
                Integer.class, jobId).isEmpty();
    }

    @Override
    public Optional<StoredJob> find(UUID jobId) {
        return select("", jobId);
    }

    @Override
    public Optional<StoredJob> lockPreviewReady(UUID jobId) {
        return select(" AND kind = 'listening_csv' AND status = 'preview_ready' FOR UPDATE", jobId);
    }

    @Override
    public java.util.Map<UUID, String> fileNames(java.util.Collection<UUID> jobIds) {
        java.util.Map<UUID, String> names = new java.util.HashMap<>();
        jdbc.query("SELECT job_id, files -> 0 ->> 'filename' FROM import_job WHERE job_id = ANY (?)",
                ps -> ps.setArray(1, ps.getConnection().createArrayOf("uuid", jobIds.toArray())), rs -> {
                    if (rs.getString(2) != null) {
                        names.put(rs.getObject(1, UUID.class), rs.getString(2));
                    }
                });
        return names;
    }

    private Optional<StoredJob> select(String suffix, UUID jobId) {
        return jdbc.query("""
                SELECT job_id, kind, status, files::text, attempts, error, created_by, created_at, finished_at,
                       preview::text, warnings::text
                FROM import_job WHERE job_id = ?""" + suffix, (rs, i) -> {
                    List<SourceFile> files = read(rs.getString(4), new TypeReference<List<SourceFile>>() { });
                    Preview preview = rs.getString(10) == null ? null : read(rs.getString(10), new TypeReference<Preview>() { });
                    List<Issue> warnings = rs.getString(11) == null ? List.of()
                            : read(rs.getString(11), new TypeReference<List<Issue>>() { });
                    return new StoredJob(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                            files.isEmpty() ? null : files.getFirst(), rs.getInt(5), rs.getString(6),
                            rs.getObject(7, UUID.class), rs.getTimestamp(8).toInstant(),
                            rs.getTimestamp(9) == null ? null : rs.getTimestamp(9).toInstant(),
                            preview == null || preview.clips() == null ? List.of() : preview.clips(), warnings);
                }, jobId).stream().findFirst();
    }

    private static final String LIST_FILTER = """
             WHERE (CAST(? AS text) IS NULL OR kind = ?)
               AND (cardinality(CAST(? AS text[])) = 0 OR status = ANY (CAST(? AS text[])))
            """;

    @Override
    public List<JobSummary> page(String kind, List<String> statuses, String sortField, boolean ascending, int offset,
            int limit) {
        String column = sortField.equals("finishedAt") ? "finished_at" : "created_at";
        String direction = ascending ? "ASC" : "DESC";
        String[] wanted = statuses.toArray(String[]::new);
        return jdbc.query("""
                SELECT job_id, kind, status, attempts, error, files -> 0 ->> 'filename',
                       COALESCE(jsonb_array_length(COALESCE(preview -> 'clips', preview -> 'items', preview -> 'topics')), 0),
                       created_at, finished_at
                FROM import_job
                """ + LIST_FILTER + " ORDER BY " + column + " " + direction + " NULLS LAST, job_id LIMIT ? OFFSET ?",
                (rs, i) -> new JobSummary(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getInt(4),
                        rs.getString(5), rs.getString(6), rs.getInt(7), rs.getTimestamp(8).toInstant(),
                        rs.getTimestamp(9) == null ? null : rs.getTimestamp(9).toInstant()),
                kind, kind, wanted, wanted, limit, offset);
    }

    @Override
    public long count(String kind, List<String> statuses) {
        String[] wanted = statuses.toArray(String[]::new);
        Long n = jdbc.queryForObject("SELECT count(*) FROM import_job" + LIST_FILTER, Long.class, kind, kind, wanted,
                wanted);
        return n == null ? 0 : n;
    }

    @Override
    public boolean claim(UUID jobId) {
        return jdbc.update("UPDATE import_job SET status = 'processing' WHERE job_id = ? AND status = 'queued'", jobId) > 0;
    }

    @Override
    public List<UUID> queued(String kind, int limit) {
        // retry_at: job chờ hạn mức AI (V32) chưa tới giờ chạy lại
        return jdbc.queryForList("""
                SELECT job_id FROM import_job
                WHERE kind = ? AND status = 'queued' AND (retry_at IS NULL OR retry_at <= now())
                ORDER BY created_at LIMIT ?
                """, UUID.class, kind, limit);
    }

    @Override
    public void previewReady(UUID jobId, List<StoredClip> clips, List<Issue> warnings, Instant at) {
        jdbc.update("""
                UPDATE import_job SET status = 'preview_ready', preview = ?::jsonb, warnings = ?::jsonb, error = NULL,
                                      finished_at = ?
                WHERE job_id = ? AND status = 'processing'
                """, write(new Preview(clips)), write(warnings), Timestamp.from(at), jobId);
    }

    @Override
    public void failed(UUID jobId, String error, List<Issue> warnings, Instant at) {
        jdbc.update("""
                UPDATE import_job SET status = 'failed', error = ?, warnings = ?::jsonb, finished_at = ?
                WHERE job_id = ? AND status = 'processing'
                """, error, write(warnings), Timestamp.from(at), jobId);
    }

    @Override
    public boolean replacePreview(UUID jobId, List<StoredClip> clips, List<Issue> warnings) {
        return jdbc.update("""
                UPDATE import_job SET preview = ?::jsonb, warnings = ?::jsonb
                WHERE job_id = ? AND status = 'preview_ready'
                """, write(new Preview(clips)), write(warnings), jobId) > 0;
    }

    @Override
    public Optional<Integer> setClipAudio(UUID jobId, int clipIndex, ClipAudio audio) {
        // jsonb_set trên đúng một phần tử: không ghi đè bản sửa preview chạy song song
        return jdbc.queryForList("""
                UPDATE import_job
                SET preview = jsonb_set(preview, ARRAY['clips', ?::text, 'audio'], ?::jsonb), attempts = attempts + 1
                WHERE job_id = ? AND status = 'preview_ready' AND jsonb_array_length(preview -> 'clips') > ?
                RETURNING attempts
                """, Integer.class, String.valueOf(clipIndex), write(audio), jobId, clipIndex).stream().findFirst();
    }

    @Override
    public boolean markSaved(UUID jobId, List<StoredClip> clips, Instant at) {
        return jdbc.update("""
                UPDATE import_job SET status = 'saved', preview = ?::jsonb, finished_at = ?
                WHERE job_id = ? AND status = 'preview_ready'
                """, write(new Preview(clips)), Timestamp.from(at), jobId) > 0;
    }

    private static String write(Object value) {
        try {
            return JSON.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private static <T> T read(String json, TypeReference<T> type) {
        try {
            return JSON.readValue(json, type);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }
}
