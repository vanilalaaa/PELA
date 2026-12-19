package com.pela.writing.adapter.in.job;

import com.pela.writing.application.port.in.BackfillWritingGradedEventsUseCase;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Tạo bù gamification (star_event, streak, bộ đếm Final Test, huy hiệu) cho dữ liệu có trước khi nối adapter thật,
 * hoặc khi lần gửi trực tiếp bị lỗi. Chạy một lần khi khởi động (pela.jobs.enabled); gamification chống trùng.
 */
@Component
public class WritingGamificationBackfillJob {

    private static final Logger log = LoggerFactory.getLogger(WritingGamificationBackfillJob.class);

    private final BackfillWritingGradedEventsUseCase backfill;
    private final boolean enabled;

    public WritingGamificationBackfillJob(BackfillWritingGradedEventsUseCase backfill, @Value("${pela.jobs.enabled:true}") boolean enabled) {
        this.backfill = backfill;
        this.enabled = enabled;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onStartup() {
        if (!enabled) {
            return;
        }
        try {
            log.info("Gamification backfill (writing): {} events sent", backfill.backfill());
        } catch (RuntimeException e) {
            log.error("Gamification backfill (writing) failed: {}", e.getClass().getSimpleName());
        }
    }
}
