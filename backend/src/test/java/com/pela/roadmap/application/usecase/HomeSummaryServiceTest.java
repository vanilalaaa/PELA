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
import com.pela.roadmap.application.port.out.VocabularyPort;
import com.pela.shared.domain.CefrLevel;
import com.pela.srs.application.port.in.GetDueReviewCardsUseCase;
import com.pela.srs.application.port.in.ReviewPoolQueryUseCase;
import com.pela.writing.application.port.in.WritingProgressUseCase;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** SRS 4.2.3: tiến độ từng kỹ năng ở Trang chủ. */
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

        // Kho ôn có thêm từ ngoài cấp (từ riêng, cấp khác): không tính vào tiến độ
        UUID known = UUID.randomUUID();
        VocabularyPort vocabulary = mock(VocabularyPort.class);
        ReviewPoolQueryUseCase pool = mock(ReviewPoolQueryUseCase.class);
        when(vocabulary.publishedLevelVocabIds("B1")).thenReturn(List.of(known, UUID.randomUUID(), UUID.randomUUID()));
        when(pool.poolVocabIds(user)).thenReturn(List.of(known, UUID.randomUUID()));

        var service = new HomeSummaryService(roadmap, stats, due, mock(NotificationInboxUseCase.class),
                mock(ChallengeStatusUseCase.class), listening, writing, vocabulary, pool);
        var summary = service.summary(user);

        assertThat(summary.listening()).isNull();
        assertThat(summary.writing()).isEqualTo(new Progress(2, 5));
        assertThat(summary.vocabulary()).isEqualTo(new Progress(1, 3));
        assertThat(summary.overall()).isNull();

        when(vocabulary.publishedLevelVocabIds("B1")).thenReturn(List.of());
        assertThat(service.summary(user).vocabulary()).isNull();
    }
}
