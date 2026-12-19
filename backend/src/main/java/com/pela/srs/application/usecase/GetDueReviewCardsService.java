package com.pela.srs.application.usecase;

import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.srs.application.port.in.GetDueReviewCardsUseCase;
import com.pela.srs.application.port.out.ReviewCardPort;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class GetDueReviewCardsService implements GetDueReviewCardsUseCase {

    private final ReviewCardPort cards;
    private final LearnerClock clock;
    private final Sm2Settings settings;

    public GetDueReviewCardsService(ReviewCardPort cards, LearnerClock clock, Sm2Settings settings) {
        this.cards = cards;
        this.clock = clock;
        this.settings = settings;
    }

    @Override
    public DuePage dueCards(UUID userId, int page, int limit) {
        if (page < 1 || limit < 1 || limit > MAX_LIMIT) {
            throw new ValidationFailedException("VALIDATION_FAILED", "page must be >= 1 and limit between 1 and "
                    + MAX_LIMIT, Map.of("page", page, "limit", limit, "maxLimit", MAX_LIMIT));
        }
        LocalDate today = clock.today(userId);
        long total = cards.countDue(userId, today);
        long offset = (long) (page - 1) * limit;
        List<DueCard> items = offset >= total ? List.of()
                : cards.findDue(userId, today, settings.current().weakErrorCount(), (int) offset, limit);
        return new DuePage(page, limit, total, today, items);
    }
}
