package com.pela.assessment.application.usecase;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pela.assessment.application.port.out.AnswerLogPort;
import com.pela.assessment.application.port.out.LevelUpAttemptPort;
import com.pela.identity.application.port.in.LearnerLevelUseCase;
import com.pela.roadmap.application.port.in.LevelProgressUseCase;
import com.pela.roadmap.application.port.in.VocabularyCatalogUseCase;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.domain.CefrLevel;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.generator.VocabEntry;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

class LevelChangeServiceTest {

    private static final UUID USER = UUID.randomUUID();

    private final LevelUpAttemptPort attempts = mock(LevelUpAttemptPort.class);
    private final LearnerLevelUseCase levels = mock(LearnerLevelUseCase.class);
    private final VocabularyCatalogUseCase vocabulary = mock(VocabularyCatalogUseCase.class);
    private final SettingsPort settings = mock(SettingsPort.class);
    private final ClockPort clock = mock(ClockPort.class);
    private final IdGeneratorPort ids = mock(IdGeneratorPort.class);
    private final LevelChangeService service = new LevelChangeService(attempts, mock(AnswerLogPort.class), levels,
            mock(LevelProgressUseCase.class), vocabulary, settings, clock, ids, mock(TransactionPort.class));

    @Test
    void lostStartRaceWithNoOpenAttemptLeftAsksToRetryOnce() {
        when(levels.currentLevel(USER)).thenReturn(Optional.of(CefrLevel.A2));
        when(clock.now()).thenReturn(Instant.parse("2026-12-22T00:00:00Z"));
        when(ids.newId()).thenReturn(UUID.randomUUID());
        when(settings.requiredInt(anyString())).thenReturn(5);
        when(vocabulary.levelVocabulary("C1")).thenReturn(IntStream.range(0, 8)
                .mapToObj(i -> new VocabEntry(UUID.randomUUID(), "word" + i, "nghĩa " + i, "This is word" + i + ".",
                        null, "Travel", "C1"))
                .toList());
        when(attempts.latestFailed(USER)).thenReturn(Optional.empty());
        // Lượt thắng race đã đóng trước khi đọc lại
        when(attempts.findOpen(USER)).thenReturn(Optional.empty());
        when(attempts.insert(any())).thenReturn(false);

        // LEVEL_UP_CONFLICT luôn kèm attemptId nên không dùng cho trường hợp này
        assertThatThrownBy(() -> service.startLevelUp(USER, CefrLevel.C1)).isInstanceOf(ConflictException.class)
                .hasFieldOrPropertyWithValue("code", "LEVEL_UP_RETRY");
        verify(attempts, times(1)).insert(any());
    }
}
