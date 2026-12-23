package com.pela.platform.application.usecase;

import com.pela.platform.application.port.in.AppFeedbackUseCase;
import com.pela.platform.application.port.out.AppFeedbackPort;
import com.pela.platform.application.port.out.AppFeedbackPort.NewReport;
import com.pela.platform.domain.AppFeedbackPolicy;
import com.pela.platform.domain.ReportScreenshot;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.StoragePort;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class AppFeedbackService implements AppFeedbackUseCase {

    private static final Logger log = LoggerFactory.getLogger(AppFeedbackService.class);
    static final String SCREENSHOT_MAX_KB = "report.screenshot_max_kb";
    static final String SCREENSHOT_UNUSED_DAYS = "report.screenshot_unused_days";
    private static final int PURGE_BATCH = 200;

    private final AppFeedbackPort port;
    private final ClockPort clock;
    private final IdGeneratorPort ids;
    private final StoragePort storage;
    private final SettingsPort settings;

    public AppFeedbackService(AppFeedbackPort port, ClockPort clock, IdGeneratorPort ids, StoragePort storage,
            SettingsPort settings) {
        this.storage = storage;
        this.settings = settings;
        this.port = port;
        this.clock = clock;
        this.ids = ids;
    }

    @Override
    public UUID rate(UUID userId, Integer stars, String comment, String appVersion) {
        String trimmed = comment == null || comment.isBlank() ? null : comment.trim();
        AppFeedbackPolicy.checkRating(stars, trimmed, appVersion).ifPresent(f -> {
            throw invalid(f);
        });
        UUID id = ids.newId();
        port.insertRating(id, userId, stars, trimmed, appVersion, clock.now());
        return id;
    }

    @Override
    public ScreenshotUpload signScreenshotUpload(UUID userId, String contentType, Long bytes) {
        String extension = ReportScreenshot.extension(contentType).orElseThrow(() -> invalid("contentType"));
        if (bytes == null || bytes < 1 || bytes > maxScreenshotBytes()) {
            throw invalid("bytes");
        }
        String path = ReportScreenshot.path(userId, ids.newId(), extension);
        Instant now = clock.now();
        String url = storage.signedUploadUrl(StoragePort.APP_REPORT_SCREENSHOTS_BUCKET, path);
        // Ghi trước khi app có URL để ảnh không gắn vào báo cáo nào vẫn được dọn
        port.recordScreenshotUpload(path, now);
        return new ScreenshotUpload(path, url, now.plus(StoragePort.SIGNED_UPLOAD_TTL));
    }

    private long maxScreenshotBytes() {
        return settings.requiredInt(SCREENSHOT_MAX_KB) * 1024L;
    }

    @Override
    public int purgeUnusedScreenshots() {
        Instant cutoff = clock.now().minus(Duration.ofDays(settings.requiredInt(SCREENSHOT_UNUSED_DAYS)));
        int purged = 0;
        String after = null;
        List<String> due = port.screenshotUploadsBefore(cutoff, after, PURGE_BATCH);
        while (!due.isEmpty()) {
            for (String path : due) {
                after = path;
                if (!port.screenshotInUse(path)) {
                    try {
                        storage.delete(StoragePort.APP_REPORT_SCREENSHOTS_BUCKET, path);
                        purged++;
                    } catch (StoragePort.StorageException e) {
                        log.warn("Unused app report screenshot could not be deleted, will retry");
                        continue;
                    }
                }
                port.forgetScreenshotUpload(path);
            }
            due = port.screenshotUploadsBefore(cutoff, after, PURGE_BATCH);
        }
        return purged;
    }

    /**
     * App tải ảnh thẳng lên Storage nên kiểm lại tệp thật; tệp sai bị xoá, tệp chưa từng được tải lên thì từ chối. Storage
     * không phản hồi thì vẫn nhận báo cáo: nội dung learner viết quan trọng hơn ảnh.
     */
    private String checkedScreenshot(UUID userId, String path) {
        if (path == null) {
            return null;
        }
        if (!ReportScreenshot.belongsTo(userId, path)) {
            throw invalid("screenshotPath");
        }
        byte[] content;
        try {
            content = storage.download(StoragePort.APP_REPORT_SCREENSHOTS_BUCKET, path);
        } catch (StoragePort.ObjectNotFoundException e) {
            throw invalid("screenshotPath");
        } catch (StoragePort.StorageException e) {
            log.warn("App report screenshot could not be checked");
            return path;
        }
        if (content == null || content.length > maxScreenshotBytes() || !ReportScreenshot.matchesContent(path, content)) {
            try {
                storage.delete(StoragePort.APP_REPORT_SCREENSHOTS_BUCKET, path);
            } catch (StoragePort.StorageException e) {
                log.warn("Rejected app report screenshot could not be deleted");
            }
            throw invalid("screenshotPath");
        }
        return path;
    }

    @Override
    public AppReportReceipt report(UUID userId, ReportCommand c) {
        if (c.reportId() == null) {
            throw invalid("reportId");
        }
        var existing = port.findReport(c.reportId());
        if (existing.isPresent()) {
            return receipt(userId, existing.get());
        }
        String message = c.message() == null ? null : c.message().trim();
        AppFeedbackPolicy.checkReport(c.category(), message, c.source(), c.context()).ifPresent(f -> {
            throw invalid(f);
        });
        if (c.screenshotPath() != null && port.screenshotInUse(c.screenshotPath())) {
            // Lần gửi trùng của cùng báo cáo có thể vừa ghi xong sau lần đọc ở trên
            return port.findReport(c.reportId()).map(r -> receipt(userId, r))
                    .orElseThrow(() -> invalid("screenshotPath"));
        }
        String screenshot = checkedScreenshot(userId, c.screenshotPath());
        Instant now = clock.now();
        boolean inserted = port.insertReport(new NewReport(c.reportId(), userId, c.category(), message, c.source(),
                c.context() == null ? Map.of() : c.context(), c.questionId(), c.clipId(), screenshot, now));
        if (!inserted) {
            // Không trùng reportId thì là một báo cáo khác vừa dùng chính ảnh này
            return port.findReport(c.reportId()).map(r -> receipt(userId, r))
                    .orElseThrow(() -> invalid("screenshotPath"));
        }
        return new AppReportReceipt(c.reportId(), "open", now);
    }

    @Override
    public boolean reported(UUID userId, UUID reportId) {
        return port.findReport(reportId).filter(r -> userId.equals(r.userId())).isPresent();
    }

    private static AppReportReceipt receipt(UUID userId, AppFeedbackPort.StoredReport r) {
        if (!userId.equals(r.userId())) {
            throw new ConflictException("REPORT_ID_CONFLICT", "reportId is already used", null);
        }
        return new AppReportReceipt(r.reportId(), r.status(), r.createdAt());
    }

    private static ValidationFailedException invalid(String field) {
        return new ValidationFailedException("VALIDATION_FAILED", field + " is invalid",
                List.of(Map.of("field", field, "message", field + " is invalid")));
    }
}
