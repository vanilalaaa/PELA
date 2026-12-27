package com.pela.roadmap.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.pela.roadmap.domain.RoadmapPolicy.FinalTestConfig;
import com.pela.roadmap.domain.RoadmapPolicy.TopicView;
import com.pela.shared.domain.CefrLevel;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class RoadmapPolicyTest {

    static final FinalTestConfig CONFIG = new FinalTestConfig(20, 3, 30, 80);
    final UUID t1 = UUID.randomUUID();
    final UUID t2 = UUID.randomUUID();
    final UUID l11 = UUID.randomUUID();
    final UUID l12 = UUID.randomUUID();
    final UUID l21 = UUID.randomUUID();

    List<RoadmapTopic> topics() {
        return List.of(new RoadmapTopic(t1, CefrLevel.A2, "One", 1), new RoadmapTopic(t2, CefrLevel.A2, "Two", 2));
    }

    Map<UUID, List<RoadmapLesson>> lessons() {
        return Map.of(t1, List.of(new RoadmapLesson(l11, t1, 1, 10), new RoadmapLesson(l12, t1, 2, 10)),
                t2, List.of(new RoadmapLesson(l21, t2, 1, 10)));
    }

    List<TopicView> build(Map<UUID, TopicProgress> topicRows, Map<UUID, LessonProgress> lessonRows,
            Map<UUID, Integer> attempts) {
        return RoadmapPolicy.topics(CefrLevel.A2, CefrLevel.A2, topics(), lessons(), topicRows, lessonRows, attempts,
                CONFIG);
    }

    @Test
    void freshLearnerHasFirstTopicAndLessonOpen() {
        var views = build(Map.of(), Map.of(), Map.of());
        assertThat(views.get(0).status()).isEqualTo("available");
        assertThat(views.get(0).lessons()).extracting(RoadmapPolicy.LessonView::status)
                .containsExactly("not_started", "locked");
        assertThat(views.get(0).finalTest().status()).isEqualTo("locked");
        assertThat(views.get(0).finalTest().lockReason()).isEqualTo("lessons_incomplete");
        assertThat(views.get(1).status()).isEqualTo("locked");
        assertThat(views.get(1).lockReason()).isEqualTo("previous_topic");
        assertThat(views.get(1).lessons()).extracting(RoadmapPolicy.LessonView::status).containsExactly("locked");
    }

    @Test
    void finalTestOpensAfterAllLessonsAndNextTopicAfterPass() {
        var lessonsDone = Map.of(l11, new LessonProgress(l11, "completed", 4, null, null),
                l12, new LessonProgress(l12, "completed", 5, null, null));
        var views = build(Map.of(t1, new TopicProgress(t1, "in_progress", 1, 0, null, null)), lessonsDone, Map.of(t1, 1));
        assertThat(views.get(0).finalTest().status()).isEqualTo("available");
        assertThat(views.get(0).finalTest().attemptsUsed()).isEqualTo(1);
        assertThat(views.get(0).finalTest().attemptsAllowed()).isEqualTo(3);

        var passed = build(Map.of(t1, new TopicProgress(t1, "completed", 1, 0, null, null)), lessonsDone, Map.of());
        assertThat(passed.get(0).finalTest().status()).isEqualTo("passed");
        assertThat(passed.get(1).status()).isEqualTo("available");
    }

    @Test
    void lockedFinalTestKeepsLessonsPlayableAndShowsUnlockProgress() {
        var lessonsDone = Map.of(l11, new LessonProgress(l11, "completed", 2, null, null),
                l12, new LessonProgress(l12, "completed", 3, null, null));
        var views = build(Map.of(t1, new TopicProgress(t1, "locked", 2, 12, null, null)), lessonsDone, Map.of(t1, 1));
        TopicView t = views.get(0);
        assertThat(t.lockReason()).isEqualTo("final_test_failed");
        assertThat(t.isOpen()).isTrue();
        assertThat(t.lessons()).extracting(RoadmapPolicy.LessonView::status).containsOnly("completed");
        assertThat(t.finalTest().status()).isEqualTo("locked");
        assertThat(t.finalTest().attemptsAllowed()).isEqualTo(1);
        assertThat(t.finalTest().starsEarnedSinceLock()).isEqualTo(12);
        assertThat(t.finalTest().starsRequiredToUnlock()).isEqualTo(30);
        assertThat(views.get(1).lockReason()).isEqualTo("previous_topic");
    }

    @Test
    void levelsBelowAreCompletedAndAboveAreLocked() {
        var below = RoadmapPolicy.topics(CefrLevel.A2, CefrLevel.B1, topics(), lessons(), Map.of(), Map.of(), Map.of(), CONFIG);
        assertThat(below).extracting(TopicView::status).containsOnly("completed");
        assertThat(below.get(1).lessons().get(0).status()).isEqualTo("not_started");
        var above = RoadmapPolicy.topics(CefrLevel.A2, CefrLevel.A1, topics(), lessons(), Map.of(), Map.of(), Map.of(), CONFIG);
        assertThat(above).extracting(TopicView::lockReason).containsOnly("level_locked");
    }
}
