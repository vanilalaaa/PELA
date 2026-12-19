package com.pela.roadmap.adapter.in.web;

import com.pela.roadmap.application.port.in.HomeSummaryUseCase;
import com.pela.roadmap.application.port.in.HomeSummaryUseCase.HomeSummary;
import com.pela.shared.adapter.in.web.CurrentUserId;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** UC-06: dữ liệu Trang chủ. */
@RestController
public class HomeController {

    private final HomeSummaryUseCase home;

    public HomeController(HomeSummaryUseCase home) {
        this.home = home;
    }

    @GetMapping("/v1/home/summary")
    public HomeSummary summary(@CurrentUserId UUID userId) {
        return home.summary(userId);
    }
}
