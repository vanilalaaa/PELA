package com.pela.admin.adapter.in.web;

import com.pela.admin.application.port.in.ListeningImportJobUseCase;
import com.pela.admin.application.port.in.RoadmapImportJobUseCase;
import com.pela.admin.application.port.in.WritingImportJobUseCase;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.admin.application.port.in.ListeningImportJobUseCase.AudioPreview;
import com.pela.admin.application.port.in.ListeningImportJobUseCase.SaveResult;
import com.pela.admin.application.port.in.ListeningImportJobUseCase.UploadCommand;
import com.pela.listening.application.port.in.ListeningDrafts.ClipDraft;
import com.pela.shared.adapter.in.web.CurrentUserId;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.UUID;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * UC-19: nhập Listening từ CSV (quyền Admin kiểm ở AdminAccessInterceptor cho mọi /v1/admin/**). Chỉ map request ↔
 * use case.
 */
@RestController
@RequestMapping("/v1/admin/imports")
public class AdminImportController {

    static final String LISTENING_TEMPLATE = "templates/listening-import-template.csv";

    static final String ROADMAP_TEMPLATE = "templates/roadmap-import-template.csv";

    private final ListeningImportJobUseCase imports;
    private final RoadmapImportJobUseCase roadmap;
    private final WritingImportJobUseCase writing;

    public AdminImportController(ListeningImportJobUseCase imports, RoadmapImportJobUseCase roadmap,
            WritingImportJobUseCase writing) {
        this.imports = imports;
        this.roadmap = roadmap;
        this.writing = writing;
    }

    /** API-34: tệp Writing đã tải lên signed URL ({@code POST /admin/uploads}); 202, theo dõi bằng GET. */
    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.ACCEPTED)
    public WritingImportJobDto createFromUpload(@CurrentUserId UUID adminId,
            @Valid @RequestBody UploadedFileRequest request) {
        if (!WritingImportJobUseCase.KIND.equals(request.kind())) {
            throw new ValidationFailedException("UNSUPPORTED_IMPORT_KIND",
                    "Only writing_file imports are created from an uploaded object", null);
        }
        return WritingImportJobDto.of(writing.create(adminId, request.objectPath(), request.fileName()));
    }

    /** 202: job queued, xử lý nền; theo dõi bằng GET /v1/admin/imports/{jobId}. */
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.ACCEPTED)
    public Object upload(@CurrentUserId UUID adminId, @RequestParam String kind,
            @RequestParam("file") MultipartFile file) throws IOException {
        if (RoadmapImportJobUseCase.KIND.equals(kind)) {
            return roadmap.upload(adminId, file.getOriginalFilename(), file.getContentType(), file.getBytes());
        }
        return imports.upload(adminId, new UploadCommand(kind, file.getOriginalFilename(), file.getContentType(),
                file.getBytes()));
    }

    @GetMapping("/{jobId}")
    public Object get(@PathVariable UUID jobId) {
        if (writing.isWritingJob(jobId)) {
            return WritingImportJobDto.of(writing.get(jobId));
        }
        return imports.get(jobId);
    }

    /** Listening gửi {@code clips}; Writing gửi {@code items} (API-35). */
    @PatchMapping("/{jobId}/preview")
    public Object updatePreview(@CurrentUserId UUID adminId, @PathVariable UUID jobId,
            @Valid @RequestBody PreviewRequest request) {
        if (writing.isWritingJob(jobId)) {
            if (request.items() == null) {
                throw new ValidationFailedException("VALIDATION_FAILED", "items is required",
                        List.of(java.util.Map.of("field", "items", "code", "REQUIRED")));
            }
            return WritingImportJobDto.of(writing.updatePreview(adminId, jobId,
                    request.items().stream().map(WritingImportJobDto.Item::toDomain).toList()));
        }
        if (request.clips() == null) {
            throw new ValidationFailedException("VALIDATION_FAILED", "clips is required",
                    List.of(java.util.Map.of("field", "clips", "code", "REQUIRED")));
        }
        return imports.updatePreview(adminId, jobId, request.clips());
    }

    @PostMapping("/{jobId}/clips/{clipIndex}/tts")
    public AudioPreview generateAudio(@CurrentUserId UUID adminId, @PathVariable UUID jobId,
            @PathVariable int clipIndex) {
        return imports.generateAudio(adminId, jobId, clipIndex);
    }

    @PostMapping("/{jobId}/save")
    public Object save(@CurrentUserId UUID adminId, @PathVariable UUID jobId) {
        if (writing.isWritingJob(jobId)) {
            WritingImportJobUseCase.SaveResult r = writing.save(adminId, jobId);
            return java.util.Map.of("jobId", r.jobId(), "itemIds", r.itemIds());
        }
        return imports.save(adminId, jobId);
    }

    /** Admin.QuestionBank.ImportListening: tải file mẫu. */
    @GetMapping("/templates/listening")
    public ResponseEntity<byte[]> listeningTemplate() throws IOException {
        return template(LISTENING_TEMPLATE, "listening-import-template.csv");
    }

    /** Admin.Roadmap.Import: tải file mẫu. */
    @GetMapping("/templates/roadmap")
    public ResponseEntity<byte[]> roadmapTemplate() throws IOException {
        return template(ROADMAP_TEMPLATE, "roadmap-import-template.csv");
    }

    private static ResponseEntity<byte[]> template(String resource, String filename) throws IOException {
        byte[] body;
        try (InputStream in = new ClassPathResource(resource).getInputStream()) {
            body = in.readAllBytes();
        }
        return ResponseEntity.ok()
                .contentType(new MediaType("text", "csv", java.nio.charset.StandardCharsets.UTF_8))
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(filename).build().toString())
                .body(body);
    }

    /** Đúng một trong hai: {@code clips} (Listening) hoặc {@code items} (Writing). */
    public record PreviewRequest(List<ClipDraft> clips, @Valid List<WritingImportJobDto.Item> items) {
    }

    public record UploadedFileRequest(@NotNull String kind, @NotNull String objectPath, String fileName) {
    }
}
