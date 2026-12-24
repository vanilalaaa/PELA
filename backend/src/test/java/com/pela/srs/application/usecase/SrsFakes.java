package com.pela.srs.application.usecase;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.pela.identity.application.port.in.GetCurrentUserUseCase;
import com.pela.identity.domain.UserAccount;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.srs.application.port.in.GetDueReviewCardsUseCase.DueCard;
import com.pela.srs.application.port.out.ReviewCardPort;
import com.pela.srs.domain.CardStatus;
import com.pela.srs.domain.Sm2State;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/** Port giả trong bộ nhớ cho test use case srs. */
final class SrsFakes {

    static final Map<String, String> SETTINGS = Map.of(
            "srs.default_ef", "2.5",
            "srs.ef_floor", "1.3",
            "srs.quality_correct", "5",
            "srs.quality_incorrect", "2",
            "srs.reinforce_after_incorrect", "3",
            "srs.first_intervals_days", "[1,6]",
            "srs.weak_graduation_ef", "2.18",
            "srs.weak_error_count", "2");

    private SrsFakes() {
    }

    static Sm2Settings settings() {
        SettingsPort port = key -> Optional.ofNullable(SETTINGS.get(key));
        return new Sm2Settings(port);
    }

    static LearnerClock clock(UUID userId, String timezone, Instant now) {
        GetCurrentUserUseCase users = mock(GetCurrentUserUseCase.class);
        UserAccount account = mock(UserAccount.class);
        when(account.timezone()).thenReturn(timezone);
        when(users.currentUser(userId)).thenReturn(account);
        return new LearnerClock(users, () -> now);
    }

    /** review_card + answer_log giả. */
    static final class InMemoryCards implements ReviewCardPort {

        final Map<UUID, Card> poolByVocab = new HashMap<>();
        final Map<UUID, LocalDate> nextReview = new HashMap<>();
        final List<UUID> saveOrder = new ArrayList<>();
        UUID lastWritingVocab;
        LocalDate lastWritingDate;
        double lastWritingEf;
        Object[] lastGraduate;
        Object[] lastFindDue;

        final List<UUID> errorIncrements = new ArrayList<>();

        @Override
        public List<UUID> poolVocabIds(UUID userId) {
            return List.copyOf(poolByVocab.keySet());
        }

        @Override
        public List<UUID> cardVocabIds(UUID userId, String sinceXid) {
            return List.copyOf(poolByVocab.keySet());
        }

        @Override
        public void incrementErrorCounts(UUID userId, java.util.Collection<UUID> vocabIds) {
            errorIncrements.addAll(vocabIds);
        }

        UUID addPoolCard(UUID vocabId, Sm2State state, CardStatus status) {
            UUID cardId = UUID.randomUUID();
            poolByVocab.put(vocabId, new Card(cardId, vocabId, state, status));
            return cardId;
        }

        Card card(UUID vocabId) {
            return poolByVocab.get(vocabId);
        }

        @Override
        public Set<String> wordsInPool(UUID userId, Collection<String> lowercaseWords) {
            return Set.of();
        }

        @Override
        public UUID upsertForWritingReview(UUID userId, UUID vocabId, LocalDate today, double defaultEf) {
            lastWritingVocab = vocabId;
            lastWritingDate = today;
            lastWritingEf = defaultEf;
            return UUID.nameUUIDFromBytes(vocabId.toString().getBytes());
        }

        @Override
        public Map<UUID, Card> lockPoolCards(UUID userId, Collection<UUID> vocabIds) {
            Map<UUID, Card> result = new HashMap<>();
            vocabIds.forEach(v -> Optional.ofNullable(poolByVocab.get(v)).ifPresent(c -> result.put(v, c)));
            return result;
        }

        @Override
        public void saveReviews(List<ReviewUpdate> updates) {
            for (ReviewUpdate u : updates) {
                Card old = poolByVocab.values().stream().filter(c -> c.cardId().equals(u.cardId())).findFirst()
                        .orElseThrow();
                poolByVocab.put(old.vocabId(), new Card(u.cardId(), old.vocabId(), u.state(), u.status()));
                nextReview.put(old.vocabId(), u.nextReviewDate());
                saveOrder.add(old.vocabId());
            }
        }

        @Override
        public int countLearned(UUID userId) {
            return (int) poolByVocab.values().stream()
                    .filter(c -> c.status() == CardStatus.REVIEW || c.status() == CardStatus.MASTERED).count();
        }

        @Override
        public long countDue(UUID userId, LocalDate today) {
            return 3;
        }

        @Override
        public List<DueCard> findDue(UUID userId, LocalDate today, int weakErrorCount, int offset, int limit) {
            lastFindDue = new Object[] {today, weakErrorCount, offset, limit};
            return List.of();
        }

        @Override
        public GraduationCounts graduate(UUID userId, Collection<UUID> vocabIds, LocalDate today, double defaultEf,
                double weakEf, int weakErrorCount) {
            lastGraduate = new Object[] {List.copyOf(vocabIds), today, defaultEf, weakEf, weakErrorCount};
            return new GraduationCounts(vocabIds.size(), 1, 0);
        }
    }
}
