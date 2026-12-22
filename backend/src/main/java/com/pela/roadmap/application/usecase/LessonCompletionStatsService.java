package com.pela.roadmap.application.usecase;

import com.pela.roadmap.application.port.in.LessonCompletionStatsUseCase;
import com.pela.roadmap.application.port.out.LessonCompletionStatsPort;
import java.time.Instant;
import org.springframework.stereotype.Service;

@Service
public class LessonCompletionStatsService implements LessonCompletionStatsUseCase {

    private final LessonCompletionStatsPort completions;

    public LessonCompletionStatsService(LessonCompletionStatsPort completions) {
        this.completions = completions;
    }

    @Override
    public long firstCompletionsSince(Instant since) {
        return completions.firstCompletionsSince(since);
    }
}
