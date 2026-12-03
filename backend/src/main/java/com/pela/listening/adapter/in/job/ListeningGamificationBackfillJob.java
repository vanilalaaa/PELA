package com.pela.listening.adapter.in.job;

import com.pela.listening.application.port.in.BackfillListeningCompletedEventsUseCase;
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
public class ListeningGamificationBackfillJob {

    private static final Logger log = LoggerFactory.getLogger(ListeningGamificationBackfillJob.class);

    private final BackfillListeningCompletedEventsUseCase backfill;
    private final boolean enabled;

    public ListeningGamificationBackfillJob(BackfillListeningCompletedEventsUseCase backfill, @Value("${pela.jobs.enabled:true}") boolean enabled) {
        this.backfill = backfill;
        this.enabled = enabled;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onStartup() {
        if (!enabled) {
            return;
        }
        try {
            log.info("Gamification backfill (listening): {} events sent", backfill.backfill());
        } catch (RuntimeException e) {
            log.error("Gamification backfill (listening) failed: {}", e.getClass().getSimpleName());
        }
    }
}
