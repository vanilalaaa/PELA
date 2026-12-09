package com.pela.challenge.adapter.in.web;

import com.pela.challenge.application.port.in.PracticeHubUseCase;
import com.pela.challenge.application.port.in.PracticeHubUseCase.PracticeHub;
import com.pela.shared.adapter.in.web.CurrentUserId;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** UC-08, UC-09: trung tâm luyện tập. */
@RestController
public class PracticeHubController {

    private final PracticeHubUseCase hub;

    public PracticeHubController(PracticeHubUseCase hub) {
        this.hub = hub;
    }

    @GetMapping("/v1/practice/hub")
    public PracticeHub hub(@CurrentUserId UUID userId) {
        return hub.hub(userId);
    }
}
