package com.pela.srs.application.usecase;

import com.pela.srs.application.port.in.ReviewPoolQueryUseCase;
import com.pela.srs.application.port.out.ReviewCardPort;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class ReviewPoolQueryService implements ReviewPoolQueryUseCase {

    private final ReviewCardPort cards;

    public ReviewPoolQueryService(ReviewCardPort cards) {
        this.cards = cards;
    }

    @Override
    public List<UUID> poolVocabIds(UUID userId) {
        return cards.poolVocabIds(userId);
    }

    @Override
    public List<UUID> cardVocabIds(UUID userId, String sinceXid) {
        return cards.cardVocabIds(userId, sinceXid);
    }
}
