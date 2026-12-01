package com.pela.srs.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.srs.application.port.in.ApplyReviewAnswersUseCase.ApplyResult;
import com.pela.srs.application.port.in.ApplyReviewAnswersUseCase.ReviewAnswer;
import com.pela.srs.domain.CardStatus;
import com.pela.srs.domain.Sm2State;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ApplyReviewAnswersServiceTest {

    private static final UUID USER = UUID.randomUUID();
    private static final UUID CHALLENGE = UUID.randomUUID();
    /** 17:30Z = 00:30 ngày 02/12 giờ Việt Nam. */
    private static final Instant NOW = Instant.parse("2026-12-01T17:30:00Z");
    private static final Sm2State FRESH = new Sm2State(2.5, 0, 0, 0, false, 0);

    private final TransactionPort tx = new TransactionPort() {
        @Override
        public <T> T inTransaction(java.util.function.Supplier<T> work) {
            return work.get();
        }
    };
    private SrsFakes.InMemoryCards cards;
    private ApplyReviewAnswersService service;

    @BeforeEach
    void setUp() {
        cards = new SrsFakes.InMemoryCards();
        service = new ApplyReviewAnswersService(cards, tx, SrsFakes.clock(USER, "Asia/Ho_Chi_Minh", NOW),
                SrsFakes.settings());
    }

    private static ReviewAnswer answer(UUID vocabId, boolean correct, Instant at) {
        return new ReviewAnswer(UUID.randomUUID(), vocabId, correct, at, "mcq", "{\"options\":[]}", "\"a\"");
    }

    @Test
    void appliesAnswersInAnsweredAtOrderNotListOrder() {
        UUID vocab = UUID.randomUUID();
        cards.addPoolCard(vocab, FRESH, CardStatus.NEW);
        // Gửi đúng (sau) trước sai (trước): thứ tự đúng là sai → đúng → EF 2.18 + 0.1 = 2.28, repetitions 1.
        ApplyResult result = service.apply(USER, CHALLENGE, List.of(
                answer(vocab, true, NOW.minusSeconds(60)),
                answer(vocab, false, NOW.minusSeconds(120))));

        assertThat(result).isEqualTo(new ApplyResult(2, 0, 0));
        assertThat(cards.card(vocab).state()).isEqualTo(new Sm2State(2.28, 1, 1, 0, false, 1));
        assertThat(cards.card(vocab).status()).isEqualTo(CardStatus.REVIEW);
    }

    @Test
    void resendingSameBatchDoesNotUpdateTwice() {
        UUID vocab = UUID.randomUUID();
        cards.addPoolCard(vocab, FRESH, CardStatus.NEW);
        List<ReviewAnswer> batch = List.of(answer(vocab, true, NOW.minusSeconds(10)));

        service.apply(USER, CHALLENGE, batch);
        ApplyResult again = service.apply(USER, CHALLENGE, batch);

        assertThat(again).isEqualTo(new ApplyResult(0, 1, 0));
        assertThat(cards.card(vocab).state().repetitionCount()).isEqualTo(1);
        assertThat(cards.saveOrder).hasSize(1);
    }

    @Test
    void cardsOutsideReviewPoolAreNotScheduled() {
        UUID notInPool = UUID.randomUUID();
        ApplyResult result = service.apply(USER, CHALLENGE, List.of(answer(notInPool, false, NOW)));

        assertThat(result).isEqualTo(new ApplyResult(0, 0, 1));
        assertThat(cards.saveOrder).isEmpty();
        assertThat(cards.answerIds).hasSize(1);
    }

    @Test
    void thirdConsecutiveMissSetsReinforcement() {
        UUID vocab = UUID.randomUUID();
        cards.addPoolCard(vocab, FRESH, CardStatus.NEW);
        service.apply(USER, CHALLENGE, List.of(answer(vocab, false, NOW.minusSeconds(3)),
                answer(vocab, false, NOW.minusSeconds(2)), answer(vocab, false, NOW.minusSeconds(1))));

        assertThat(cards.card(vocab).state()).isEqualTo(new Sm2State(1.3, 0, 1, 3, true, 3));
        assertThat(cards.card(vocab).status()).isEqualTo(CardStatus.LEARNING);
    }

    @Test
    void nextReviewDateUsesLearnerLocalDate() {
        UUID vocab = UUID.randomUUID();
        cards.addPoolCard(vocab, FRESH, CardStatus.NEW);
        // 17:30Z ngày 01/12 = 00:30 ngày 02/12 ở Việt Nam → interval 1 → 03/12 (UTC sẽ ra 02/12).
        service.apply(USER, CHALLENGE, List.of(answer(vocab, true, NOW)));

        assertThat(cards.nextReview.get(vocab)).isEqualTo(LocalDate.of(2026, 12, 3));
    }

    @Test
    void futureDeviceTimeIsClampedToServerTime() {
        UUID vocab = UUID.randomUUID();
        cards.addPoolCard(vocab, FRESH, CardStatus.NEW);
        service.apply(USER, CHALLENGE, List.of(answer(vocab, true, NOW.plusSeconds(86_400 * 10))));

        assertThat(cards.nextReview.get(vocab)).isEqualTo(LocalDate.of(2026, 12, 3));
    }

    @Test
    void rejectsMissingRawAnswerAndRepeatedIds() {
        UUID vocab = UUID.randomUUID();
        ReviewAnswer noRaw = new ReviewAnswer(UUID.randomUUID(), vocab, true, NOW, "mcq", null, "\"a\"");
        assertThatThrownBy(() -> service.apply(USER, CHALLENGE, List.of(noRaw)))
                .isInstanceOf(ValidationFailedException.class);

        ReviewAnswer badType = new ReviewAnswer(UUID.randomUUID(), vocab, true, NOW, "essay", "{}", "\"a\"");
        assertThatThrownBy(() -> service.apply(USER, CHALLENGE, List.of(badType)))
                .isInstanceOf(ValidationFailedException.class);

        ReviewAnswer a = answer(vocab, true, NOW);
        assertThatThrownBy(() -> service.apply(USER, CHALLENGE, List.of(a, a)))
                .isInstanceOf(ValidationFailedException.class);
        assertThat(cards.answerIds).isEmpty();
    }
}
