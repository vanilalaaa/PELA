package com.pela.roadmap.adapter.in.web;

import com.pela.roadmap.application.port.in.RoadmapUseCase;
import com.pela.roadmap.domain.RoadmapPolicy.TopicView;
import com.pela.shared.adapter.in.web.CurrentUserId;
import com.pela.shared.domain.CefrLevel;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** UC-06, UC-07: lộ trình và chi tiết Topic. */
@RestController
public class RoadmapController {

    private final RoadmapUseCase roadmap;

    public RoadmapController(RoadmapUseCase roadmap) {
        this.roadmap = roadmap;
    }

    @GetMapping("/v1/roadmap")
    public RoadmapResponse roadmap(@CurrentUserId UUID userId, @RequestParam(required = false) CefrLevel level) {
        var r = roadmap.roadmap(userId, level);
        return new RoadmapResponse(r.level().name(), r.currentLevel().name(), r.topics());
    }

    @GetMapping("/v1/roadmap/{topicId}")
    public TopicView topic(@CurrentUserId UUID userId, @PathVariable UUID topicId) {
        return roadmap.topic(userId, topicId);
    }

    public record RoadmapResponse(String level, String currentLevel, List<TopicView> topics) {
    }
}
