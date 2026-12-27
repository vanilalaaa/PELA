package com.pela.writing.application.usecase;

import com.pela.rag.application.port.in.GetServedPromptUseCase;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.application.usecase.AdminInputs;
import com.pela.shared.domain.Paging;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.PelaException;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.sync.application.port.in.RecordSyncConflictUseCase;
import com.pela.writing.application.port.in.WritingDraftUseCase;
import com.pela.writing.application.port.out.WritingDraftPort;
import com.pela.writing.application.port.out.WritingDraftPort.NewDraft;
import com.pela.writing.application.port.out.WritingPromptPort;
import com.pela.writing.application.port.out.WritingSubmissionPort;
import com.pela.writing.domain.TextAnalysis;
import com.pela.writing.domain.WritingTitle;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class WritingDraftService implements WritingDraftUseCase {

    static final String MAX_DRAFTS = "writing.max_drafts";
    static final String MAX_CHARS = "writing.draft_max_chars";

    /** sync_conflict.entity_type của nháp Writing. */
    static final String CONFLICT_ENTITY = "writing_draft";

    private final WritingDraftPort drafts;
    private final WritingSubmissionPort submissions;
    private final PromptResolver resolver;
    private final SettingsPort settings;
    private final ClockPort clock;
    private final TransactionPort tx;
    private final RecordSyncConflictUseCase conflicts;

    public WritingDraftService(WritingDraftPort drafts, WritingSubmissionPort submissions, WritingPromptPort prompts,
            GetServedPromptUseCase servedPrompts, SettingsPort settings, ClockPort clock,
            TransactionPort tx, RecordSyncConflictUseCase conflicts) {
        this.drafts = drafts;
        this.submissions = submissions;
        this.resolver = new PromptResolver(prompts, servedPrompts);
        this.settings = settings;
        this.clock = clock;
        this.tx = tx;
        this.conflicts = conflicts;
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
                throw alreadySubmitted(existing.get().status());
            }
            return new CreateResult(drafts.draft(userId, c.draftId()).orElseThrow(), false);
        }
        String text = text(c.text());
        if (drafts.countDrafts(userId) >= settings.requiredInt(MAX_DRAFTS)) {
            throw new ConflictException("DRAFT_LIMIT_REACHED", "Too many drafts",
                    Map.of("maxDrafts", settings.requiredInt(MAX_DRAFTS)));
        }
        String source = c.promptSource() == null ? "freeform" : c.promptSource();
        String title = TitleInput.resolve(source, c.title(), null);
        PromptResolver.ResolvedPrompt prompt = resolver.resolve(userId, source, c.promptQuestionId(), c.ragCacheId());
        Instant now = clock.now();
        boolean inserted = drafts.insert(new NewDraft(c.draftId(), userId, source,
                prompt == null ? null : prompt.questionId(), prompt == null ? null : prompt.ragCacheId(),
                prompt == null ? null : prompt.text(), title, WritingTitle.excerpt(text), text, TextAnalysis.countWords(text), now));
        return new CreateResult(drafts.draft(userId, c.draftId())
                .orElseThrow(() -> new ConflictException("SUBMISSION_ID_CONFLICT", "Submission id is already used",
                        null)), inserted);
    }

    @Override
    public UpdateResult update(UUID userId, UUID draftId, String rawTitle, String rawText, Instant baseUpdatedAt) {
        if (baseUpdatedAt == null) {
            throw AdminInputs.invalid("baseUpdatedAt", "baseUpdatedAt is required");
        }
        String text = text(rawText);
        return tx.inTransaction(() -> {
            DraftView current = drafts.lockDraft(userId, draftId).orElseThrow(() -> missingDraft(userId, draftId));
            String title = TitleInput.resolve(current.promptSource(), rawTitle, current.title());
            if (current.text().equals(text) && Objects.equals(current.title(), title)) {
                return new UpdateResult(current, false); // Gửi lại do mất phản hồi: giữ nguyên, không tính là xung đột
            }
            boolean conflict = isNewer(current, baseUpdatedAt);
            if (conflict) {
                conflicts.record(userId, CONFLICT_ENTITY, draftId, losingVersion(current));
            }
            // Mỗi lần sửa có updatedAt riêng (tới mili giây) để lần sau còn phát hiện được xung đột
            Instant now = millis(clock.now());
            Instant next = millis(current.updatedAt()).plusMillis(1);
            drafts.updateText(userId, draftId, title, WritingTitle.excerpt(text), text,
                    TextAnalysis.countWords(text), now.isAfter(next) ? now : next);
            return new UpdateResult(drafts.draft(userId, draftId).orElseThrow(), conflict);
        });
    }

    @Override
    public DeleteResult delete(UUID userId, UUID draftId, Instant baseUpdatedAt) {
        return tx.inTransaction(() -> {
            DraftView current = drafts.lockDraft(userId, draftId).orElse(null);
            if (current == null) {
                submissions.find(draftId).filter(e -> e.userId().equals(userId)).ifPresent(e -> {
                    throw alreadySubmitted(e.status());
                });
                return DeleteResult.NOT_FOUND;
            }
            boolean conflict = baseUpdatedAt != null && isNewer(current, baseUpdatedAt);
            if (conflict) {
                conflicts.record(userId, CONFLICT_ENTITY, draftId, losingVersion(current));
            }
            drafts.delete(userId, draftId);
            return conflict ? DeleteResult.CONFLICT : DeleteResult.DELETED;
        });
    }

    /** Client JS chỉ giữ được mili giây. */
    private static boolean isNewer(DraftView current, Instant baseUpdatedAt) {
        return millis(current.updatedAt()).isAfter(millis(baseUpdatedAt));
    }

    private PelaException missingDraft(UUID userId, UUID draftId) {
        return submissions.find(draftId).filter(e -> e.userId().equals(userId))
                .<PelaException>map(e -> alreadySubmitted(e.status()))
                .orElseGet(() -> new NotFoundException("DRAFT_NOT_FOUND", "Draft not found", null));
    }

    private static ConflictException alreadySubmitted(String status) {
        return new ConflictException("DRAFT_ALREADY_SUBMITTED", "Draft was already submitted", Map.of("status", status));
    }

    private static Map<String, Object> losingVersion(DraftView d) {
        Map<String, Object> version = new LinkedHashMap<>();
        version.put("title", d.title());
        version.put("text", d.text());
        version.put("wordCount", d.wordCount());
        version.put("updatedAt", d.updatedAt().toString());
        return version;
    }

    private static Instant millis(Instant value) {
        return value.truncatedTo(ChronoUnit.MILLIS);
    }

    @Override
    public List<DraftView> drafts(UUID userId) {
        return drafts.drafts(userId);
    }

    @Override
    public HistoryPage history(UUID userId, int page, int limit) {
        AdminInputs.requirePaging(page, limit);
        return new HistoryPage(drafts.submitted(userId, Paging.offset(page, limit), limit), page, limit,
                drafts.countSubmitted(userId), submissions.scoreTrend(userId, limit),
                submissions.topIssueCategories(userId));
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
