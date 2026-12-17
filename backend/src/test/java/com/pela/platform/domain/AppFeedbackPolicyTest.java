package com.pela.platform.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;

class AppFeedbackPolicyTest {

    @Test
    void ratingLimits() {
        assertThat(AppFeedbackPolicy.checkRating(5, null, "1.0.0")).isEmpty();
        assertThat(AppFeedbackPolicy.checkRating(0, null, null)).contains("stars");
        assertThat(AppFeedbackPolicy.checkRating(null, null, null)).contains("stars");
        assertThat(AppFeedbackPolicy.checkRating(3, "x".repeat(501), null)).contains("comment");
        assertThat(AppFeedbackPolicy.checkRating(3, null, "x".repeat(21))).contains("appVersion");
    }

    @Test
    void reportLimits() {
        Map<String, String> ctx = Map.of("screen", "lesson", "appVersion", "1.0.0", "device", "Pixel 7", "os", "14");
        assertThat(AppFeedbackPolicy.checkReport("bug", "Crash", "shake", ctx)).isEmpty();
        assertThat(AppFeedbackPolicy.checkReport("crash", "Crash", "shake", ctx)).contains("category");
        assertThat(AppFeedbackPolicy.checkReport("bug", " ", "shake", ctx)).contains("message");
        assertThat(AppFeedbackPolicy.checkReport("bug", "Crash", "email", ctx)).contains("source");
        assertThat(AppFeedbackPolicy.checkReport("bug", "Crash", "settings", Map.of("email", "a@b.c")))
                .contains("context");
    }
}
