package com.pela.srs.adapter.in.web;

import com.pela.shared.adapter.in.web.CurrentUserId;
import com.pela.srs.application.port.in.GetDueReviewCardsUseCase;
import com.pela.srs.application.port.in.GetDueReviewCardsUseCase.DuePage;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** SM2.DueList.Endpoint: thẻ ôn đến hạn của learner đang đăng nhập (SEC-4). Chỉ map request ↔ use case. */
@RestController
@RequestMapping("/v1/review-cards")
public class ReviewCardController {

    private final GetDueReviewCardsUseCase dueCards;

    public ReviewCardController(GetDueReviewCardsUseCase dueCards) {
        this.dueCards = dueCards;
    }

    @GetMapping("/due")
    public DuePage due(@CurrentUserId UUID userId, @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "" + GetDueReviewCardsUseCase.DEFAULT_LIMIT) int limit) {
        return dueCards.dueCards(userId, page, limit);
    }
}
