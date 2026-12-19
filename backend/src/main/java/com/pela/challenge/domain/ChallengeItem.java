package com.pela.challenge.domain;

import com.pela.shared.domain.assessment.AssessmentQuestion;
import java.time.Instant;

/** Một câu của phiên; item_id = questionId do bộ sinh câu tạo (tất định theo seed). */
public record ChallengeItem(int position, String source, AssessmentQuestion question, Boolean correct,
        String userAnswer, Instant answeredAt) {
}
