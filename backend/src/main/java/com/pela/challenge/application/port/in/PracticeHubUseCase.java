package com.pela.challenge.application.port.in;

import com.pela.challenge.application.port.in.ChallengeStatusUseCase.TodayChallenge;
import java.util.UUID;

/** UC-08, UC-09: trung tâm luyện tập - trạng thái Daily/Weekly Challenge và số thẻ cần ôn. */
public interface PracticeHubUseCase {

    PracticeHub hub(UUID userId);

    record PracticeHub(TodayChallenge challenge, long dueReviewCount) {
    }
}
