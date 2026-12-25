package com.pela.platform.adapter.out.supabase;

import com.pela.shared.adapter.out.health.CachedHealthIndicator;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.StoragePort;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.actuate.health.Health;
import org.springframework.boot.actuate.health.Status;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Thành phần {@code storage}: đủ bucket và đúng chế độ công khai/riêng tư thì UP. Bucket riêng tư bị để công khai là lộ
 * dữ liệu người học nên cũng là DOWN. Kiểm một lần ở nền khi khởi động để ghi log.
 */
@Component("storageHealthIndicator")
class StorageHealthIndicator extends CachedHealthIndicator {

    private static final Logger log = LoggerFactory.getLogger(StorageHealthIndicator.class);

    /** Bucket → công khai hay không (backend/README.md, mục Storage buckets). */
    static final Map<String, Boolean> EXPECTED = new LinkedHashMap<>();

    static {
        EXPECTED.put(StoragePort.IMPORTS_BUCKET, false);
        EXPECTED.put(StoragePort.LISTENING_AUDIO_BUCKET, false);
        EXPECTED.put(StoragePort.AVATARS_BUCKET, false);
        EXPECTED.put(StoragePort.VOCABULARY_MEDIA_BUCKET, true);
        EXPECTED.put(StoragePort.APP_REPORT_SCREENSHOTS_BUCKET, false);
    }

    private final SupabaseStorageRestAdapter storage;

    /** ObjectProvider: khi StoragePort dùng adapter khác (vd bản giả trong test) thì không có gì để kiểm. */
    @Autowired
    StorageHealthIndicator(ObjectProvider<SupabaseStorageRestAdapter> storage, ClockPort clock) {
        this(storage.getIfAvailable(), clock);
    }

    StorageHealthIndicator(SupabaseStorageRestAdapter storage, ClockPort clock) {
        super(clock);
        this.storage = storage;
    }

    @Override
    protected Health check() {
        if (storage == null || !storage.configured()) {
            return Health.unknown().withDetail("error", "not configured").build();
        }
        Map<String, Boolean> actual;
        try {
            actual = storage.bucketVisibility();
        } catch (StoragePort.StorageException ex) {
            return Health.down().withDetail("error", (ex.getCause() == null ? ex : ex.getCause()).getClass().getSimpleName()).build();
        }
        List<String> problems = new ArrayList<>();
        EXPECTED.forEach((bucket, isPublic) -> {
            Boolean found = actual.get(bucket);
            if (found == null) {
                problems.add(bucket + " is missing");
            } else if (!found.equals(isPublic)) {
                problems.add(bucket + " must be " + (isPublic ? "public" : "private"));
            }
        });
        return problems.isEmpty() ? Health.up().build() : Health.down().withDetail("problems", problems).build();
    }

    @EventListener(ApplicationReadyEvent.class)
    void logAtStartup() {
        if (storage != null && storage.configured()) {
            Thread.ofVirtual().name("storage-check").start(this::logStatus);
        }
    }

    private void logStatus() {
        Health health = health();
        if (Status.UP.equals(health.getStatus())) {
            log.info("Storage buckets OK: {}", String.join(", ", EXPECTED.keySet()));
        } else {
            log.warn("Storage buckets NOT OK: {}", health.getDetails());
        }
    }
}
