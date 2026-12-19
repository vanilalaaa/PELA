package com.pela.listening.adapter.out.event;

import com.pela.gamification.application.port.in.RecordSessionCompletedUseCase;
import com.pela.gamification.application.port.in.RecordSessionCompletedUseCase.Command;
import com.pela.gamification.domain.SessionSource;
import com.pela.listening.application.port.out.ListeningCompletedEventPort;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Phiên nghe hoàn thành → gamification (BR-11, BR-16, BR-20, BR-36): chỉ cộng {@code starsAdded} vào Star và bộ đếm
 * mở khoá; streak luôn được tính. Idempotent theo sessionId.
 */
@Component
public class GamificationListeningCompletedEventAdapter implements ListeningCompletedEventPort {

    private static final Logger log = LoggerFactory.getLogger(GamificationListeningCompletedEventAdapter.class);

    private final RecordSessionCompletedUseCase sessions;

    public GamificationListeningCompletedEventAdapter(RecordSessionCompletedUseCase sessions) {
        this.sessions = sessions;
    }

    @Override
    public void listeningCompleted(ListeningCompleted event) {
        // Kết quả bài đã lưu; gamification lỗi thì job tạo bù gửi lại lúc khởi động (idempotent)
        try {
            sessions.record(new Command(event.userId(), SessionSource.LISTENING, event.sessionId(), event.stars(),
                    event.starsAdded(), event.completedAt(), event.clipId()));
        } catch (RuntimeException e) {
            log.warn("Gamification event failed (listening completed): {} id={}", e.getClass().getSimpleName(),
                    event.sessionId());
        }
    }
}
