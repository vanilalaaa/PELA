package com.pela.writing.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pela.identity.application.port.in.GetCurrentUserUseCase;
import com.pela.identity.domain.UserAccount;
import com.pela.notification.application.port.in.NotifyUseCase;
import com.pela.roadmap.application.port.in.VocabularyCatalogUseCase;
import com.pela.shared.application.port.out.AiCallException;
import com.pela.shared.application.port.out.AiCallException.Kind;
import com.pela.shared.application.port.out.ContentFilterPort;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.application.port.out.LlmPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.usecase.AiRetry;
import com.pela.srs.application.port.in.PromoteMisusedWordsUseCase;
import com.pela.srs.application.port.in.ReviewQueueUseCase;
import com.pela.support.MutableClock;
import com.pela.writing.application.port.out.WritingGradedEventPort;
import com.pela.writing.application.port.out.WritingPromptPort;
import com.pela.writing.application.port.out.WritingSubmissionPort;
import com.pela.writing.application.port.out.WritingSubmissionPort.Claimed;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** RetryPendingGradings (Bảng 3.6): bài chấm lỗi được hẹn lại, dừng, hay chờ hạn mức AI. */
class WritingRegradeTest {

    private static final Instant NOW = Instant.parse("2026-12-22T03:00:00Z");

    private final WritingSubmissionPort submissions = mock(WritingSubmissionPort.class);
    private final LlmPort llm = mock(LlmPort.class);
    private final SettingsPort settings = mock(SettingsPort.class);
    private final GetCurrentUserUseCase users = mock(GetCurrentUserUseCase.class);
    private final MutableClock clock = new MutableClock(NOW);
    private final WritingGradingService service = new WritingGradingService(submissions, mock(WritingPromptPort.class), llm,
            mock(ContentFilterPort.class), users, mock(VocabularyCatalogUseCase.class), mock(ReviewQueueUseCase.class),
            mock(PromoteMisusedWordsUseCase.class), settings, clock, mock(IdGeneratorPort.class),
            mock(WritingGradedEventPort.class), mock(NotifyUseCase.class), new AiRetry(settings, d -> { }, clock));
    private final UUID id = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        when(settings.requiredInt("ai.grading_timeout_ms")).thenReturn(20_000);
        when(settings.requiredInt("writing.grading_max_attempts")).thenReturn(3);
        when(settings.requiredInt("writing.grading_retry_delay_minutes")).thenReturn(5);
        when(settings.requiredInt("writing.repetition_min_count")).thenReturn(3);
        when(settings.requiredString("ai.quota_reset_timezone")).thenReturn("America/Los_Angeles");
        when(users.currentUser(any())).thenReturn(mock(UserAccount.class));
        when(submissions.dueForGrading(NOW, 10)).thenReturn(List.of(id));
    }

    private void attempt(int attempts, AiCallException error) {
        when(submissions.claim(eq(id), eq(NOW), any())).thenReturn(Optional.of(new Claimed(id, UUID.randomUUID(),
                "I like cats. They are nice.", null, null, 6, attempts)));
        when(llm.generateJson(anyString(), anyMap(), any(), any(Duration.class))).thenThrow(error);
        assertThat(service.gradeDue(10)).isEqualTo(1);
    }

    private void verifyCalls(int n) {
        verify(llm, times(n)).generateJson(anyString(), anyMap(), any(), any(Duration.class));
    }

    @Test
    void twoTimeoutsScheduleAnotherAttempt() {
        attempt(1, new AiCallException(Kind.TIMEOUT, "slow"));
        verifyCalls(2);
        verify(submissions).markRetryQueued(id, NOW.plus(Duration.ofMinutes(5)));
    }

    @Test
    void lastAttemptFailsForGood() {
        attempt(3, new AiCallException(Kind.INVALID_JSON, "bad"));
        verify(submissions).markFailed(id);
        verify(submissions, never()).markRetryQueued(any(), any());
    }

    @Test
    void safetyBlockIsNotRetried() {
        attempt(1, new AiCallException(Kind.SAFETY_BLOCKED, "blocked"));
        verifyCalls(1);
        verify(submissions).markFailed(id);
    }

    @Test
    void rateLimitWaitsWithoutUsingAnAttempt() {
        attempt(3, new AiCallException(Kind.RATE_LIMITED, "429", null, Duration.ofMinutes(9), false));
        verifyCalls(1);
        verify(submissions).markRateLimited(id, NOW.plus(Duration.ofMinutes(9)));
        verify(submissions, never()).markFailed(any());
    }

    @Test
    void dailyQuotaWaitsForTheProviderReset() {
        attempt(1, new AiCallException(Kind.RATE_LIMITED, "429", null, null, true));
        // 00:05 ngày 22/12 giờ Los Angeles
        verify(submissions).markRateLimited(id, Instant.parse("2026-12-22T08:05:00Z"));
    }

    @Test
    void submissionTakenByAnotherWorkerIsSkipped() {
        when(submissions.claim(any(), any(), any())).thenReturn(Optional.empty());
        assertThat(service.gradeDue(10)).isEqualTo(1);
        verify(llm, never()).generateJson(anyString(), anyMap(), any(), any(Duration.class));
        verify(submissions, never()).markRetryQueued(any(), any());
    }
}
