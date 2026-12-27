package com.pela.listening.application.usecase;

import com.pela.listening.application.port.in.ListeningProgressUseCase;
import com.pela.listening.application.port.out.ListeningClipPort;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class ListeningProgressService implements ListeningProgressUseCase {

    private final ListeningClipPort clips;

    public ListeningProgressService(ListeningClipPort clips) {
        this.clips = clips;
    }

    @Override
    public LevelProgress progress(UUID userId, String cefrLevel) {
        // Chỉ tính bài learner mở được, cùng tập với màn chọn bài nghe
        int done = 0;
        int total = 0;
        for (var topic : clips.topics(userId, cefrLevel)) {
            done += topic.completedCount();
            total += topic.clipCount();
        }
        return new LevelProgress(done, total);
    }
}
