package com.pela.roadmap.application.usecase;

import com.pela.roadmap.application.port.in.LearnerActivityUseCase;
import com.pela.roadmap.application.port.out.LearnerActivityPort;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class LearnerActivityService implements LearnerActivityUseCase {

    private final LearnerActivityPort port;

    public LearnerActivityService(LearnerActivityPort port) {
        this.port = port;
    }

    @Override
    public Map<UUID, LessonRef> lessons(Collection<UUID> sessionIds) {
        return sessionIds.isEmpty() ? Map.of() : port.lessons(sessionIds);
    }

    @Override
    public List<FinalTestResult> recentFinalTests(UUID userId, int limit) {
        return port.recentFinalTests(userId, limit);
    }
}
