package com.pela.srs.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pela.gamification.application.port.in.RecordAchievementUseCase;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.srs.application.port.in.ApplyReviewAnswersUseCase.ApplyResult;
import com.pela.srs.application.port.in.ApplyReviewAnswersUseCase.ReviewAnswer;
import com.pela.srs.domain.CardStatus;
import com.pela.srs.domain.Sm2State;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.function.IntSupplier;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ApplyReviewAnswersServiceTest {

    private static final UUID USER = UUID.randomUUID();
    private static final UUID SESSION = UUID.randomUUID();
    /** 17:30Z = 00:30 ngày 02/12 giờ Việt Nam. */
    private static final Instant NOW = Instant.parse("2026-12-01T17:30:00Z");
    private static final Sm2State FRESH = new Sm2State(2.5, 0, 0, 0, false, 0);

    private final TransactionPort tx = new TransactionPort() {
        @Override
        public <T> T inTransaction(Supplier<T> work) {
            return work.get();
        }
    };
    private final RecordAchievementUseCase achievements = mock(RecordAchievementUseCase.class);
    private SrsFakes.InMemoryCards cards;
    private ApplyReviewAnswersService service;

    @BeforeEach
    void setUp() {
        cards = new SrsFakes.InMemoryCards();
        service = new ApplyReviewAnswersService(cards, tx, SrsFakes.clock(USER, "Asia/Ho_Chi_Minh", NOW),
                SrsFakes.settings(), achievements);
    }

    @Test
    void reportsLearnedWordCountForBadges() {
        UUID badge = UUID.randomUUID();
        UUID vocab = UUID.randomUUID();
        cards.addPoolCard(vocab, FRESH, CardStatus.NEW);
        cards.addPoolCard(UUID.randomUUID(), FRESH, CardStatus.LEARNING);
        when(achievements.wordsMasteredChanged(eq(USER), any())).thenAnswer(call -> {
            IntSupplier count = call.getArgument(1);
            assertThat(count.getAsInt()).isEqualTo(1);
            return List.of(badge);
        });

        ApplyResult result = service.apply(USER, SESSION, List.of(new ReviewAnswer(vocab, true, NOW)));

        assertThat(result).isEqualTo(new ApplyResult(1, 0, List.of(badge)));
    }

    @Test
    void appliesAnswersInAnsweredAtOrderNotListOrder() {
        UUID vocab = UUID.randomUUID();
        cards.addPoolCard(vocab, FRESH, CardStatus.NEW);
        // Gửi đúng (sau) trước sai (trước): thứ tự đúng là sai → đúng → EF 2.18 + 0.1 = 2.28, repetitions 1.
        ApplyResult result = service.apply(USER, SESSION, List.of(
                new ReviewAnswer(vocab, true, NOW.minusSeconds(60)),
                new ReviewAnswer(vocab, false, NOW.minusSeconds(120))));

        assertThat(result).isEqualTo(new ApplyResult(2, 0));
        assertThat(cards.card(vocab).state()).isEqualTo(new Sm2State(2.28, 1, 1, 0, false, 1));
        assertThat(cards.card(vocab).status()).isEqualTo(CardStatus.REVIEW);
    }

    @Test
    void eachIncorrectReviewIncrementsErrorCount() {
        UUID vocab = UUID.randomUUID();
        cards.addPoolCard(vocab, new Sm2State(2.5, 2, 6, 0, false, 4), CardStatus.REVIEW);
        service.apply(USER, SESSION, List.of(new ReviewAnswer(vocab, false, NOW.minusSeconds(2)),
                new ReviewAnswer(vocab, false, NOW.minusSeconds(1))));

        assertThat(cards.card(vocab).state().errorCount()).isEqualTo(6);
        assertThat(cards.card(vocab).status()).isEqualTo(CardStatus.LAPSED);
    }

    @Test
    void cardsOutsideReviewPoolAreNotScheduled() {
        ApplyResult result = service.apply(USER, SESSION, List.of(new ReviewAnswer(UUID.randomUUID(), false, NOW)));

        assertThat(result).isEqualTo(new ApplyResult(0, 1));
        assertThat(cards.saveOrder).isEmpty();
    }

    @Test
    void thirdConsecutiveMissSetsReinforcement() {
        UUID vocab = UUID.randomUUID();
        cards.addPoolCard(vocab, FRESH, CardStatus.NEW);
        service.apply(USER, SESSION, List.of(new ReviewAnswer(vocab, false, NOW.minusSeconds(3)),
                new ReviewAnswer(vocab, false, NOW.minusSeconds(2)), new ReviewAnswer(vocab, false, NOW.minusSeconds(1))));

        assertThat(cards.card(vocab).state()).isEqualTo(new Sm2State(1.3, 0, 1, 3, true, 3));
        assertThat(cards.card(vocab).status()).isEqualTo(CardStatus.LEARNING);
    }

    @Test
    void nextReviewDateUsesLearnerLocalDate() {
        UUID vocab = UUID.randomUUID();
        cards.addPoolCard(vocab, FRESH, CardStatus.NEW);
        // 17:30Z ngày 01/12 = 00:30 ngày 02/12 ở Việt Nam → interval 1 → 03/12 (UTC sẽ ra 02/12).
        service.apply(USER, SESSION, List.of(new ReviewAnswer(vocab, true, NOW)));

        assertThat(cards.nextReview.get(vocab)).isEqualTo(LocalDate.of(2026, 12, 3));
    }

    @Test
    void futureDeviceTimeIsClampedToServerTime() {
        UUID vocab = UUID.randomUUID();
        cards.addPoolCard(vocab, FRESH, CardStatus.NEW);
        service.apply(USER, SESSION, List.of(new ReviewAnswer(vocab, true, NOW.plusSeconds(86_400 * 10))));

        assertThat(cards.nextReview.get(vocab)).isEqualTo(LocalDate.of(2026, 12, 3));
    }

    @Test
    void rejectsIncompleteAnswers() {
        assertThatThrownBy(() -> service.apply(USER, SESSION, List.of(new ReviewAnswer(UUID.randomUUID(), true, null))))
                .isInstanceOf(ValidationFailedException.class);
        assertThatThrownBy(() -> service.apply(USER, SESSION, Arrays.asList((ReviewAnswer) null)))
                .isInstanceOf(ValidationFailedException.class);
        assertThat(service.apply(USER, SESSION, List.of())).isEqualTo(new ApplyResult(0, 0));
    }
}
