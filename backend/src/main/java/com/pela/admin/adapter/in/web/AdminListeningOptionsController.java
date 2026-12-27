package com.pela.admin.adapter.in.web;

import com.pela.admin.application.port.in.ListeningOptionsUseCase;
import com.pela.admin.application.port.in.ListeningOptionsUseCase.Options;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** UC-19, API-30 (quyền Admin kiểm ở AdminAccessInterceptor cho mọi /v1/admin/**). */
@RestController
public class AdminListeningOptionsController {

    private final ListeningOptionsUseCase options;

    public AdminListeningOptionsController(ListeningOptionsUseCase options) {
        this.options = options;
    }

    @GetMapping("/v1/admin/listening/options")
    public Options options() {
        return options.options();
    }
}
