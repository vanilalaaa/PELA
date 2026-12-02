package com.pela.writing.application.usecase;

import com.pela.writing.application.port.in.BackfillWritingGradedEventsUseCase;
import com.pela.writing.application.port.out.GradedSubmissionHistoryPort;
import com.pela.writing.application.port.out.WritingGradedEventPort;
import com.pela.writing.application.port.out.WritingGradedEventPort.WritingGraded;
import org.springframework.stereotype.Service;

@Service
public class BackfillWritingGradedEventsService implements BackfillWritingGradedEventsUseCase {

    private final GradedSubmissionHistoryPort history;
    private final WritingGradedEventPort events;

    public BackfillWritingGradedEventsService(GradedSubmissionHistoryPort history, WritingGradedEventPort events) {
        this.history = history;
        this.events = events;
    }

    @Override
    public int backfill() {
        int sent = 0;
        for (WritingGraded e : history.gradedSubmissions()) {
            events.writingGraded(e);
            sent++;
        }
        return sent;
    }
}
