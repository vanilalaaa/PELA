package com.pela.writing.application.usecase;

import com.pela.rag.application.port.in.GetServedPromptUseCase;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.usecase.AdminInputs;
import com.pela.shared.domain.Paging;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.writing.application.port.in.WritingDraftUseCase;
import com.pela.writing.application.port.out.WritingDraftPort;
import com.pela.writing.application.port.out.WritingDraftPort.NewDraft;
import com.pela.writing.application.port.out.WritingPromptPort;
import com.pela.writing.application.port.out.WritingSubmissionPort;
import com.pela.writing.domain.TextAnalysis;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class WritingDraftService implements WritingDraftUseCase {

    static final String MAX_DRAFTS = "writing.max_drafts";
    static final String MAX_CHARS = "writing.draft_max_chars";

    private final WritingDraftPort drafts;
    private final WritingSubmissionPort submissions;
    private final PromptResolver resolver;
    private final SettingsPort settings;
    private final ClockPort clock;

    public WritingDraftService(WritingDraftPort drafts, WritingSubmissionPort submissions, WritingPromptPort prompts,
            GetServedPromptUseCase servedPrompts, SettingsPort settings, ClockPort clock) {
        this.drafts = drafts;
        this.submissions = submissions;
        this.resolver = new PromptResolver(prompts, servedPrompts);
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public CreateResult create(UUID userId, DraftCommand c) {
        if (c.draftId() == null) {
            throw AdminInputs.invalid("draftId", "draftId is required");
        }
        var existing = submissions.find(c.draftId());
        if (existing.isPresent()) {
            if (!existing.get().userId().equals(userId)) {
                throw new ConflictException("SUBMISSION_ID_CONFLICT", "Submission id is already used", null);
            }
            if (!existing.get().status().equals("draft")) {
                throw new ConflictException("DRAFT_ALREADY_SUBMITTED", "Draft was already submitted",
                        Map.of("status", existing.get().status()));
            }
            return new CreateResult(drafts.draft(userId, c.draftId()).orElseThrow(), false);
        }
        String text = text(c.text());
        if (drafts.countDrafts(userId) >= settings.requiredInt(MAX_DRAFTS)) {
            throw new ConflictException("DRAFT_LIMIT_REACHED", "Too many drafts",
                    Map.of("maxDrafts", settings.requiredInt(MAX_DRAFTS)));
        }
        String source = c.promptSource() == null ? "freeform" : c.promptSource();
        PromptResolver.ResolvedPrompt prompt = resolver.resolve(userId, source, c.promptQuestionId(), c.ragCacheId());
        Instant now = clock.now();
        boolean inserted = drafts.insert(new NewDraft(c.draftId(), userId, source,
                prompt == null ? null : prompt.questionId(), prompt == null ? null : prompt.ragCacheId(),
                prompt == null ? null : prompt.text(), text, TextAnalysis.countWords(text), now));
        return new CreateResult(drafts.draft(userId, c.draftId())
                .orElseThrow(() -> new ConflictException("SUBMISSION_ID_CONFLICT", "Submission id is already used",
                        null)), inserted);
    }

    @Override
    public DraftView update(UUID userId, UUID draftId, String rawText) {
        String text = text(rawText);
        if (!drafts.updateText(userId, draftId, text, TextAnalysis.countWords(text), clock.now())) {
            var existing = submissions.find(draftId).filter(e -> e.userId().equals(userId));
            if (existing.isPresent()) {
                throw new ConflictException("DRAFT_ALREADY_SUBMITTED", "Draft was already submitted",
                        Map.of("status", existing.get().status()));
            }
            throw new NotFoundException("DRAFT_NOT_FOUND", "Draft not found", null);
        }
        return drafts.draft(userId, draftId).orElseThrow();
    }

    @Override
    public List<DraftView> drafts(UUID userId) {
        return drafts.drafts(userId);
    }

    @Override
    public HistoryPage history(UUID userId, int page, int limit) {
        AdminInputs.requirePaging(page, limit);
        return new HistoryPage(drafts.submitted(userId, Paging.offset(page, limit), limit), page, limit,
                drafts.countSubmitted(userId));
    }

    @Override
    public DismissResult dismissSuggestion(UUID userId, UUID suggestionId) {
        String status = drafts.suggestionStatus(userId, suggestionId)
                .orElseThrow(() -> new NotFoundException("SUGGESTION_NOT_FOUND", "Word suggestion not found", null));
        if (status.equals("dismissed")) {
            return new DismissResult(suggestionId, status);
        }
        if (!status.equals("suggested") || !drafts.dismiss(userId, suggestionId)) {
            throw new ConflictException("SUGGESTION_ALREADY_ADDED", "Word was already added to review",
                    Map.of("status", status));
        }
        return new DismissResult(suggestionId, "dismissed");
    }

    private String text(String raw) {
        String text = raw == null ? "" : raw.strip();
        int max = settings.requiredInt(MAX_CHARS);
        if (text.length() > max) {
            throw new ValidationFailedException("VALIDATION_FAILED", "text must be at most " + max + " characters",
                    List.of(Map.of("field", "text", "message", "too long")));
        }
        return text;
    }
}
