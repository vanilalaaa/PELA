package com.pela.roadmap.application.port.out;

import com.pela.roadmap.application.port.in.LearnerActivityUseCase.FinalTestResult;
import com.pela.roadmap.application.port.in.LearnerActivityUseCase.LessonRef;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public interface LearnerActivityPort {

    Map<UUID, LessonRef> lessons(Collection<UUID> sessionIds);

    List<FinalTestResult> recentFinalTests(UUID userId, int limit);
}
