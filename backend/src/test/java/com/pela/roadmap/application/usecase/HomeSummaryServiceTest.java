package com.pela.roadmap.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.pela.challenge.application.port.in.ChallengeStatusUseCase;
import com.pela.gamification.application.port.in.LearnerStatsUseCase;
import com.pela.listening.application.port.in.ListeningProgressUseCase;
import com.pela.notification.application.port.in.NotificationInboxUseCase;
import com.pela.roadmap.application.port.in.HomeSummaryUseCase.Progress;
import com.pela.shared.domain.CefrLevel;
import com.pela.srs.application.port.in.GetDueReviewCardsUseCase;
import com.pela.writing.application.port.in.WritingProgressUseCase;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** SRS 4.2.3: tiến độ Nghe, Viết ở Trang chủ. */
class HomeSummaryServiceTest {

    @Test
    void skillWithoutContentAtTheLevelIsNull() {
        UUID user = UUID.randomUUID();
        RoadmapService roadmap = mock(RoadmapService.class);
        when(roadmap.currentLevel(user)).thenReturn(CefrLevel.B1);
        when(roadmap.build(any(), any(), any())).thenReturn(List.of());
        LearnerStatsUseCase stats = mock(LearnerStatsUseCase.class, RETURNS_DEEP_STUBS);
        GetDueReviewCardsUseCase due = mock(GetDueReviewCardsUseCase.class, RETURNS_DEEP_STUBS);
        ListeningProgressUseCase listening = mock(ListeningProgressUseCase.class);
        WritingProgressUseCase writing = mock(WritingProgressUseCase.class);
        when(listening.progress(user, "B1")).thenReturn(new ListeningProgressUseCase.LevelProgress(0, 0));
        when(writing.progress(user, "B1")).thenReturn(new WritingProgressUseCase.LevelProgress(2, 5));

        var summary = new HomeSummaryService(roadmap, stats, due, mock(NotificationInboxUseCase.class),
                mock(ChallengeStatusUseCase.class), listening, writing).summary(user);

        assertThat(summary.listening()).isNull();
        assertThat(summary.writing()).isEqualTo(new Progress(2, 5));
    }
}
