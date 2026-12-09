package com.pela.roadmap.domain;

import java.util.UUID;

/** Lesson đã phát hành của Topic. */
public record RoadmapLesson(UUID lessonId, UUID topicId, int orderIndex, int newWordCount) {
}
