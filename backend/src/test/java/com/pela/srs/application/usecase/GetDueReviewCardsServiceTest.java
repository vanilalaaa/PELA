package com.pela.srs.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pela.shared.domain.exception.ValidationFailedException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class GetDueReviewCardsServiceTest {

    private static final UUID USER = UUID.randomUUID();

    private final SrsFakes.InMemoryCards cards = new SrsFakes.InMemoryCards();

    private GetDueReviewCardsService service(String zone, String now) {
        return new GetDueReviewCardsService(cards, SrsFakes.clock(USER, zone, Instant.parse(now)), SrsFakes.settings());
    }

    @Test
    void todayIsLearnerLocalDate() {
        // 16:30Z ngày 01/12 = 23:30 ở Việt Nam (vẫn 01/12); 17:30Z đã sang 02/12.
        assertThat(service("Asia/Ho_Chi_Minh", "2026-12-01T16:30:00Z").dueCards(USER, 1, 15).today())
                .isEqualTo(LocalDate.of(2026, 12, 1));
        assertThat(service("Asia/Ho_Chi_Minh", "2026-12-01T17:30:00Z").dueCards(USER, 1, 15).today())
                .isEqualTo(LocalDate.of(2026, 12, 2));
        assertThat(service("Not/AZone", "2026-12-01T17:30:00Z").dueCards(USER, 1, 15).today())
                .isEqualTo(LocalDate.of(2026, 12, 2));
    }

    @Test
    void pagingPassesOffsetAndWeakThreshold() {
        var page = service("UTC", "2026-12-01T00:00:00Z").dueCards(USER, 2, 2);
        assertThat(page.total()).isEqualTo(3);
        assertThat(cards.lastFindDue).containsExactly(LocalDate.of(2026, 12, 1), 2, 2, 2);
    }

    @Test
    void pageBeyondTotalSkipsQuery() {
        var page = service("UTC", "2026-12-01T00:00:00Z").dueCards(USER, 3, 2);
        assertThat(page.items()).isEmpty();
        assertThat(cards.lastFindDue).isNull();
    }

    @Test
    void validatesPageAndLimit() {
        var service = service("UTC", "2026-12-01T00:00:00Z");
        assertThatThrownBy(() -> service.dueCards(USER, 0, 15)).isInstanceOf(ValidationFailedException.class);
        assertThatThrownBy(() -> service.dueCards(USER, 1, 0)).isInstanceOf(ValidationFailedException.class);
        assertThatThrownBy(() -> service.dueCards(USER, 1, 101)).isInstanceOf(ValidationFailedException.class);
        assertThat(service.dueCards(USER, 1, 100).limit()).isEqualTo(100);
    }
}
