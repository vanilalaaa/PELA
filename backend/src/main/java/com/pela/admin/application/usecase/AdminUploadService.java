package com.pela.admin.application.usecase;

import com.pela.admin.application.port.in.AdminUploadUseCase;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.StoragePort;
import com.pela.shared.application.usecase.AdminInputs;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class AdminUploadService implements AdminUploadUseCase {

    static final String MAX_FILE_MB = "import.max_file_mb";
    static final Map<String, Set<String>> TYPES = Map.of(
            "image", Set.of("image/png", "image/jpeg", "image/webp"),
            "writing_file", Set.of("application/pdf", "text/plain",
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"));

    private final StoragePort storage;
    private final SettingsPort settings;
    private final IdGeneratorPort ids;
    private final com.pela.shared.application.port.out.ClockPort clock;

    static final Map<String, String> EXTENSIONS = Map.of("image/png", "png", "image/jpeg", "jpg", "image/webp", "webp");

    public AdminUploadService(StoragePort storage, SettingsPort settings, IdGeneratorPort ids,
            com.pela.shared.application.port.out.ClockPort clock) {
        this.clock = clock;
        this.storage = storage;
        this.settings = settings;
        this.ids = ids;
    }

    @Override
    public SignedUpload sign(UUID adminId, UploadRequest r) {
        Set<String> types = r.purpose() == null ? null : TYPES.get(r.purpose());
        if (types == null) {
            throw AdminInputs.invalid("purpose", "purpose must be image or writing_file");
        }
        if ("writing_file".equals(r.purpose()) && ("application/msword".equals(r.contentType())
                || r.filename() != null && r.filename().toLowerCase(java.util.Locale.ROOT).endsWith(".doc"))) {
            // ADR 0015: .doc (Word 97-2003) không đọc được; nhận lại dạng .docx hoặc .pdf
            throw WritingImportJobService.unsupported(com.pela.admin.domain.WritingSourceFile.Format.DOC_LEGACY);
        }
        if (r.contentType() == null || !types.contains(r.contentType())) {
            throw AdminInputs.invalid("contentType", "unsupported content type for " + r.purpose());
        }
        long max = settings.requiredInt(MAX_FILE_MB) * 1024L * 1024L;
        if (r.bytes() < 1 || r.bytes() > max) {
            throw AdminInputs.invalid("bytes", "file size must be 1.." + max + " bytes");
        }
        java.time.Instant expiresAt = clock.now().plus(StoragePort.SIGNED_UPLOAD_TTL);
        if (r.purpose().equals("image")) {
            if (r.topicId() == null) {
                throw AdminInputs.invalid("topicId", "topicId is required for images");
            }
            String path = r.topicId() + "/" + ids.newId() + "." + EXTENSIONS.get(r.contentType());
            String bucket = StoragePort.VOCABULARY_MEDIA_BUCKET;
            return new SignedUpload(bucket, path, storage.signedUploadUrl(bucket, path), expiresAt,
                    storage.publicUrl(bucket, path));
        }
        String name = safeName(r.filename());
        String path = "uploads/" + r.purpose() + "/" + adminId + "/" + ids.newId() + "-" + name;
        return new SignedUpload(StoragePort.IMPORTS_BUCKET, path,
                storage.signedUploadUrl(StoragePort.IMPORTS_BUCKET, path), expiresAt, null);
    }

    static String safeName(String filename) {
        String base = filename == null ? "" : filename.replaceAll(".*[/\\\\]", "");
        String cleaned = base.replaceAll("[^A-Za-z0-9._-]", "_");
        if (cleaned.isBlank() || cleaned.chars().allMatch(c -> c == '.')) {
            return "file";
        }
        return cleaned.length() > 100 ? cleaned.substring(cleaned.length() - 100) : cleaned;
    }
}
