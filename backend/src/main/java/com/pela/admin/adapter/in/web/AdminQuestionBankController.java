package com.pela.admin.adapter.in.web;

import com.pela.admin.application.port.in.AdminUploadUseCase;
import com.pela.admin.application.port.in.AdminUploadUseCase.SignedUpload;
import com.pela.admin.application.port.in.AdminUploadUseCase.UploadRequest;
import com.pela.admin.application.port.in.ImportJobAdminUseCase;
import com.pela.admin.application.port.in.ImportJobAdminUseCase.JobPage;
import com.pela.admin.application.port.in.ImportJobAdminUseCase.JobQuery;
import com.pela.admin.application.port.in.ImportJobAdminUseCase.JobStatus;
import com.pela.admin.application.port.in.QuestionBankAdminUseCase;
import com.pela.admin.application.port.in.QuestionBankAdminUseCase.BankItemDetail;
import com.pela.admin.application.port.in.QuestionBankAdminUseCase.BankPage;
import com.pela.admin.application.port.in.QuestionBankAdminUseCase.BankQuery;
import com.pela.admin.application.port.in.WritingImportJobUseCase;
import com.pela.shared.adapter.in.web.CurrentUserId;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase.PromptEdit;
import java.util.List;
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
    private final WritingImportJobUseCase writingImports;

    public AdminQuestionBankController(QuestionBankAdminUseCase bank, ImportJobAdminUseCase imports,
            AdminUploadUseCase uploads, WritingImportJobUseCase writingImports) {
        this.bank = bank;
        this.imports = imports;
        this.uploads = uploads;
        this.writingImports = writingImports;
    }

    @GetMapping("/v1/admin/question-bank")
    public BankPage list(@RequestParam(defaultValue = "writing") String skill,
            @RequestParam(required = false) String status, @RequestParam(required = false) String topic,
            @RequestParam(required = false) String cefrLevel, @RequestParam(required = false) String taskType,
            @RequestParam(required = false) String q, @RequestParam(required = false) String sort,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int limit) {
        return bank.list(new BankQuery(skill, status, topic, cefrLevel, taskType, q, sort, page, limit));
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

    /** {@code status} nhận nhiều giá trị: {@code status=queued,processing} hoặc lặp tham số. */
    @GetMapping("/v1/admin/imports")
    public JobPage importJobs(@RequestParam(required = false) String kind,
            @RequestParam(required = false) List<String> status, @RequestParam(required = false) String sort,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int limit) {
        return imports.list(new JobQuery(kind, status, sort, page, limit));
    }

    /**
     * Writing (API-35): {@code {itemIndex}} kiểm lại một thẻ, không có thì xử lý lại cả tệp; trả job Writing đầy đủ.
     * Loại khác: xử lý lại cả job, trả trạng thái.
     */
    @PostMapping("/v1/admin/imports/{jobId}/reprocess")
    public Object reprocess(@CurrentUserId UUID adminId, @PathVariable UUID jobId,
            @RequestBody(required = false) ReprocessRequest body) {
        if (writingImports.isWritingJob(jobId)) {
            if (body != null && body.itemIndex() != null) {
                return WritingImportJobDto.of(writingImports.recheck(adminId, jobId, body.itemIndex()));
            }
            imports.reprocess(adminId, jobId);
            return WritingImportJobDto.of(writingImports.get(jobId));
        }
        return imports.reprocess(adminId, jobId);
    }

    public record ReprocessRequest(Integer itemIndex, Integer clipIndex) {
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
