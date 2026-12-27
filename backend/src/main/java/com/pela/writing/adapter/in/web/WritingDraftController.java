package com.pela.writing.adapter.in.web;

import com.pela.shared.adapter.in.web.CurrentUserId;
import com.pela.writing.application.port.in.WritingDraftUseCase;
import com.pela.writing.application.port.in.WritingDraftUseCase.DismissResult;
import com.pela.writing.application.port.in.WritingDraftUseCase.DraftCommand;
import com.pela.writing.application.port.in.WritingDraftUseCase.DraftView;
import com.pela.writing.application.port.in.WritingDraftUseCase.HistoryPage;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** UC-10, UC-23: nháp, lịch sử đã nộp, bỏ qua từ gợi ý. Chỉ map request ↔ use case. */
@RestController
@RequestMapping("/v1/practice/writing")
public class WritingDraftController {

    private final WritingDraftUseCase drafts;

    public WritingDraftController(WritingDraftUseCase drafts) {
        this.drafts = drafts;
    }

    @GetMapping("/drafts")
    public Map<String, List<DraftView>> list(@CurrentUserId UUID userId) {
        return Map.of("items", drafts.drafts(userId));
    }

    /** 201 khi tạo mới, 200 khi draftId đã có (gửi lại an toàn). */
    @PostMapping("/drafts")
    public ResponseEntity<DraftView> create(@CurrentUserId UUID userId, @Valid @RequestBody CreateRequest body) {
        var result = drafts.create(userId, new DraftCommand(body.draftId(), body.promptSource(),
                body.promptQuestionId(), body.ragCacheId(), body.title(), body.text()));
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.draft());
    }

    @PutMapping("/drafts/{draftId}")
    public UpdateResponse update(@CurrentUserId UUID userId, @PathVariable UUID draftId,
            @Valid @RequestBody UpdateRequest body) {
        var result = drafts.update(userId, draftId, body.title(), body.text(), body.baseUpdatedAt());
        return new UpdateResponse(result.draft(), result.conflict());
    }

    @DeleteMapping("/drafts/{draftId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@CurrentUserId UUID userId, @PathVariable UUID draftId) {
        drafts.delete(userId, draftId, null);
    }

    @GetMapping("/history")
    public HistoryPage history(@CurrentUserId UUID userId, @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int limit) {
        return drafts.history(userId, page, limit);
    }

    @PostMapping("/vocab-suggestions/{suggestionId}/dismiss")
    public DismissResult dismiss(@CurrentUserId UUID userId, @PathVariable UUID suggestionId) {
        return drafts.dismissSuggestion(userId, suggestionId);
    }

    public record CreateRequest(@NotNull UUID draftId,
            @Pattern(regexp = "bank|ai_generated|freeform") String promptSource, UUID promptQuestionId,
            UUID ragCacheId, @Size(max = 1000) String title, String text) {

        @Override
        public String toString() {
            return "CreateRequest[" + draftId + "]";
        }
    }

    public record UpdateResponse(@JsonUnwrapped DraftView draft, boolean conflict) {
    }

    public record UpdateRequest(@Size(max = 1000) String title, @NotNull String text, @NotNull Instant baseUpdatedAt) {

        @Override
        public String toString() {
            return "UpdateRequest[...]";
        }
    }
}
