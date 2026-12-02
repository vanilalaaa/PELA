package com.pela.writing.adapter.out.event;

import com.pela.gamification.application.port.in.RecordSessionCompletedUseCase;
import com.pela.gamification.application.port.in.RecordSessionCompletedUseCase.Command;
import com.pela.gamification.domain.SessionSource;
import com.pela.writing.application.port.out.WritingGradedEventPort;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Bài Writing đã chấm → gamification (BR-10, BR-11, BR-18, BR-20): star_event, streak, bộ đếm mở khoá Final Test,
 * huy hiệu. Lỗi không làm hỏng việc lưu bài; job tạo bù gửi lại. Idempotent theo submissionId (gamification chống trùng theo (writing, submissionId)).
 */
@Component
public class GamificationWritingGradedEventAdapter implements WritingGradedEventPort {

    private static final Logger log = LoggerFactory.getLogger(GamificationWritingGradedEventAdapter.class);

    private final RecordSessionCompletedUseCase sessions;

    public GamificationWritingGradedEventAdapter(RecordSessionCompletedUseCase sessions) {
        this.sessions = sessions;
    }

    @Override
    public void writingGraded(WritingGraded event) {
        // Kết quả bài đã lưu; gamification lỗi thì job tạo bù gửi lại lúc khởi động (idempotent)
        try {
            sessions.record(new Command(event.userId(), SessionSource.WRITING, event.submissionId(), event.stars(),
                    event.stars(), event.gradedAt(), null));
        } catch (RuntimeException e) {
            log.warn("Gamification event failed (writing graded): {} id={}", e.getClass().getSimpleName(),
                    event.submissionId());
        }
    }
}
