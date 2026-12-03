package com.pela.srs.application.usecase;

import com.pela.srs.application.port.in.PromoteMisusedWordsUseCase;
import com.pela.srs.application.port.out.ReviewCardPort;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class PromoteMisusedWordsService implements PromoteMisusedWordsUseCase {

    private final ReviewCardPort cards;
    private final LearnerClock clock;
    private final Sm2Settings settings;

    public PromoteMisusedWordsService(ReviewCardPort cards, LearnerClock clock, Sm2Settings settings) {
        this.cards = cards;
        this.clock = clock;
        this.settings = settings;
    }

    @Override
    public UUID promote(UUID userId, UUID vocabId) {
        return cards.upsertForWritingReview(userId, vocabId, clock.today(userId), settings.current().defaultEf());
    }
}
