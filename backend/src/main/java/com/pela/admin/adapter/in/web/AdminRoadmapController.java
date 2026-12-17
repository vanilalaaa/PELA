package com.pela.admin.adapter.in.web;

import com.pela.admin.application.port.in.AdminTopicUseCase;
import com.pela.admin.application.port.in.AdminTopicUseCase.PublishResult;
import com.pela.admin.application.port.in.RoadmapImportJobUseCase;
import com.pela.admin.application.port.in.RoadmapImportJobUseCase.RoadmapJobView;
import com.pela.roadmap.application.port.in.RoadmapDrafts.TopicDraft;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.TopicDetail;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.TopicEdit;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.TopicFilter;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.TopicPage;
import com.pela.shared.adapter.in.web.CurrentUserId;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** UC-18: nhập lộ trình từ CSV và quản lý Topic. Chỉ map request ↔ use case. */
@RestController
public class AdminRoadmapController {

    private final RoadmapImportJobUseCase imports;
    private final AdminTopicUseCase topics;

    public AdminRoadmapController(RoadmapImportJobUseCase imports, AdminTopicUseCase topics) {
        this.imports = imports;
        this.topics = topics;
    }

    @GetMapping("/v1/admin/imports/{jobId}/roadmap")
    public RoadmapJobView job(@PathVariable UUID jobId) {
        return imports.get(jobId);
    }

    @PutMapping("/v1/admin/imports/{jobId}/roadmap")
    public RoadmapJobView updatePreview(@CurrentUserId UUID adminId, @PathVariable UUID jobId,
            @RequestBody PreviewRequest body) {
        return imports.updatePreview(adminId, jobId, body.topics());
    }

    @PostMapping("/v1/admin/imports/{jobId}/roadmap/save")
    public RoadmapJobView save(@CurrentUserId UUID adminId, @PathVariable UUID jobId) {
        return imports.save(adminId, jobId);
    }

    @GetMapping("/v1/admin/topics")
    public TopicPage list(@RequestParam(required = false) String cefrLevel,
            @RequestParam(required = false) String status, @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int limit) {
        return topics.list(new TopicFilter(cefrLevel, status, q, page, limit));
    }

    @GetMapping("/v1/admin/topics/{topicId}")
    public TopicDetail detail(@PathVariable UUID topicId) {
        return topics.detail(topicId);
    }

    @org.springframework.web.bind.annotation.DeleteMapping("/v1/admin/topics/{topicId}")
    @org.springframework.web.bind.annotation.ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void delete(@CurrentUserId UUID adminId, @PathVariable UUID topicId) {
        topics.deleteDraft(adminId, topicId);
    }

    @PatchMapping("/v1/admin/topics/{topicId}")
    public TopicDetail update(@CurrentUserId UUID adminId, @PathVariable UUID topicId, @RequestBody TopicEdit body) {
        return topics.update(adminId, topicId, body);
    }

    @PostMapping("/v1/admin/topics/{topicId}/publish")
    public PublishResult publish(@CurrentUserId UUID adminId, @PathVariable UUID topicId) {
        return topics.publish(adminId, topicId);
    }

    public record PreviewRequest(List<TopicDraft> topics) {
    }
}
