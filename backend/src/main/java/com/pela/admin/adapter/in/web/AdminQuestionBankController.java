package com.pela.admin.adapter.in.web;

import com.pela.admin.application.port.in.AdminUploadUseCase;
import com.pela.admin.application.port.in.AdminUploadUseCase.SignedUpload;
import com.pela.admin.application.port.in.AdminUploadUseCase.UploadRequest;
import com.pela.admin.application.port.in.ImportJobAdminUseCase;
import com.pela.admin.application.port.in.ImportJobAdminUseCase.JobStatus;
import com.pela.admin.application.port.in.QuestionBankAdminUseCase;
import com.pela.admin.application.port.in.QuestionBankAdminUseCase.BankItemDetail;
import com.pela.admin.application.port.in.QuestionBankAdminUseCase.BankPage;
import com.pela.admin.application.port.in.QuestionBankAdminUseCase.BankQuery;
import com.pela.shared.adapter.in.web.CurrentUserId;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase.PromptEdit;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** UC-18, UC-19: kho đề, xử lý lại / huỷ job nhập, URL tải lên. Chỉ map request ↔ use case. */
@RestController
public class AdminQuestionBankController {

    private final QuestionBankAdminUseCase bank;
    private final ImportJobAdminUseCase imports;
    private final AdminUploadUseCase uploads;

    public AdminQuestionBankController(QuestionBankAdminUseCase bank, ImportJobAdminUseCase imports,
            AdminUploadUseCase uploads) {
        this.bank = bank;
        this.imports = imports;
        this.uploads = uploads;
    }

    @GetMapping("/v1/admin/question-bank")
    public BankPage list(@RequestParam(defaultValue = "writing") String skill,
            @RequestParam(required = false) String status, @RequestParam(required = false) String topic,
            @RequestParam(required = false) String cefrLevel, @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int limit) {
        return bank.list(new BankQuery(skill, status, topic, cefrLevel, q, page, limit));
    }

    @PostMapping("/v1/admin/question-bank")
    @org.springframework.web.bind.annotation.ResponseStatus(org.springframework.http.HttpStatus.CREATED)
    public QuestionBankAdminUseCase.Created create(@CurrentUserId UUID adminId,
            @RequestBody QuestionBankAdminUseCase.NewWritingPrompt body) {
        return bank.create(adminId, body);
    }

    @GetMapping("/v1/admin/question-bank/{itemId}")
    public BankItemDetail detail(@PathVariable UUID itemId) {
        return bank.detail(itemId);
    }

    @PatchMapping("/v1/admin/question-bank/{itemId}")
    public BankItemDetail update(@CurrentUserId UUID adminId, @PathVariable UUID itemId,
            @RequestBody PromptEdit body) {
        return bank.update(adminId, itemId, body);
    }

    @PostMapping("/v1/admin/question-bank/{itemId}/retire")
    public BankItemDetail retire(@CurrentUserId UUID adminId, @PathVariable UUID itemId) {
        return bank.retire(adminId, itemId);
    }

    @PostMapping("/v1/admin/imports/{jobId}/reprocess")
    public JobStatus reprocess(@CurrentUserId UUID adminId, @PathVariable UUID jobId) {
        return imports.reprocess(adminId, jobId);
    }

    @PostMapping("/v1/admin/imports/{jobId}/cancel")
    public JobStatus cancel(@CurrentUserId UUID adminId, @PathVariable UUID jobId) {
        return imports.cancel(adminId, jobId);
    }

    @PostMapping("/v1/admin/uploads")
    public SignedUpload upload(@CurrentUserId UUID adminId, @RequestBody UploadRequest body) {
        return uploads.sign(adminId, body);
    }
}
