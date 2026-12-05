package com.pela.gamification.application.port.out;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;

public interface LearnerTotalsPort {

    Map<UUID, Integer> lessonsCompleted(Collection<UUID> userIds);

    long totalLessonsCompleted();
}
