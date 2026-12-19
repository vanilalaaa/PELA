package com.pela.onboarding.adapter.in.web;

import com.pela.onboarding.application.port.in.SurveyMappingAdminUseCase;
import com.pela.onboarding.application.port.in.SurveyMappingAdminUseCase.MappingView;
import com.pela.onboarding.application.port.in.SurveyMappingAdminUseCase.RuleInput;
import com.pela.shared.adapter.in.web.CurrentUserId;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Admin.Roadmap.SurveyMapping (K27, API-32). */
@RestController
public class AdminSurveyMappingController {

    private final SurveyMappingAdminUseCase mapping;

    public AdminSurveyMappingController(SurveyMappingAdminUseCase mapping) {
        this.mapping = mapping;
    }

    record ReplaceRequest(List<RuleInput> rules) {
    }

    @GetMapping("/v1/admin/survey-mapping")
    public MappingView view() {
        return mapping.view();
    }

    @PutMapping("/v1/admin/survey-mapping")
    public MappingView replace(@CurrentUserId UUID adminId, @RequestBody ReplaceRequest body) {
        return mapping.replace(adminId, body.rules());
    }
}
