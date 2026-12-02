package com.pela.srs.application.usecase;

import com.pela.srs.application.port.in.RecordLessonErrorsUseCase;
import com.pela.srs.application.port.out.ReviewCardPort;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class RecordLessonErrorsService implements RecordLessonErrorsUseCase {

    private final ReviewCardPort cards;

    public RecordLessonErrorsService(ReviewCardPort cards) {
        this.cards = cards;
    }

    @Override
    public void incrementErrorCounts(UUID userId, Collection<UUID> vocabIds) {
        if (!vocabIds.isEmpty()) {
            cards.incrementErrorCounts(userId, new LinkedHashSet<>(vocabIds));
        }
    }
}
