package com.pela.listening.application.usecase;

import com.pela.listening.application.port.in.BackfillListeningCompletedEventsUseCase;
import com.pela.listening.application.port.out.CompletedSessionHistoryPort;
import com.pela.listening.application.port.out.CompletedSessionHistoryPort.CompletedSession;
import com.pela.listening.application.port.out.ListeningCompletedEventPort;
import com.pela.listening.application.port.out.ListeningCompletedEventPort.ListeningCompleted;
import com.pela.listening.domain.ListeningStars;
import org.springframework.stereotype.Service;

@Service
public class BackfillListeningCompletedEventsService implements BackfillListeningCompletedEventsUseCase {

    private final CompletedSessionHistoryPort history;
    private final ListeningCompletedEventPort events;

    public BackfillListeningCompletedEventsService(CompletedSessionHistoryPort history,
            ListeningCompletedEventPort events) {
        this.history = history;
        this.events = events;
    }

    @Override
    public int backfill() {
        int sent = 0;
        for (CompletedSession s : history.completedSessions()) {
            events.listeningCompleted(new ListeningCompleted(s.sessionId(), s.userId(), s.clipId(), s.stars(),
                    ListeningStars.added(s.stars(), s.previousBest()), s.completedAt()));
            sent++;
        }
        return sent;
    }
}
