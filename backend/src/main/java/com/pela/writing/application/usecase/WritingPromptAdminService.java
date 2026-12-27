package com.pela.writing.application.usecase;

import com.pela.shared.application.usecase.AdminInputs;
import com.pela.shared.domain.Paging;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase;
import com.pela.writing.application.port.out.WritingPromptAdminPort;
import com.pela.writing.domain.WritingPromptRules;
import java.time.Instant;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class WritingPromptAdminService implements WritingPromptAdminUseCase {

    static final Set<String> STATUSES = Set.of("active", "retired");
    static final Set<String> LEVELS = Set.of("A1", "A2", "B1", "B2", "C1", "C2");
    static final int TEXT_MAX = 2000;
    static final int HINT_MAX = 500;

    private final WritingPromptAdminPort port;

    public WritingPromptAdminService(WritingPromptAdminPort port) {
        this.port = port;
    }

    @Override
    public PromptPage list(PromptFilter f) {
        AdminInputs.requirePaging(f.page(), f.limit());
        if (f.status() != null && !STATUSES.contains(f.status())) {
            throw AdminInputs.invalid("status", "status must be active or retired");
        }
        if (f.cefrLevel() != null && !LEVELS.contains(f.cefrLevel())) {
            throw AdminInputs.invalid("cefrLevel", "unknown CEFR level");
        }
        if (f.taskType() != null && !WritingPromptRules.QUESTION_TYPES.contains(f.taskType())) {
            throw AdminInputs.invalid("taskType", "taskType must be paragraph, email or essay");
        }
        var sort = AdminInputs.sort(f.sort(), SORT_FIELDS, new AdminInputs.Sort("createdAt", false));
        String q = f.q() == null || f.q().isBlank() ? null : f.q().strip();
        var filter = new WritingPromptAdminPort.Filter(f.status(), f.topic(), f.cefrLevel(), f.taskType(), q);
        return new PromptPage(port.page(filter, sort.field(), sort.ascending(), Paging.offset(f.page(), f.limit()),
                f.limit()), f.page(), f.limit(), port.count(filter));
    }

    @Override
    public java.util.Map<UUID, String> texts(java.util.Collection<UUID> questionIds) {
        return questionIds.isEmpty() ? java.util.Map.of() : port.texts(questionIds);
    }

    @Override
    public Optional<PromptRow> find(UUID questionId) {
        return port.find(questionId);
    }

    @Override
    public Optional<PromptRow> lock(UUID questionId) {
        return port.findForUpdate(questionId);
    }

    @Override
    public PromptRow update(UUID questionId, PromptEdit edit) {
        port.update(questionId, edit);
        return port.find(questionId)
                .orElseThrow(() -> new NotFoundException("QUESTION_NOT_FOUND", "Question not found", null));
    }

    @Override
    public void validateNew(NewPrompt p) {
        var issues = com.pela.writing.domain.WritingPromptRules.validate(new com.pela.writing.domain.WritingPromptRules.Draft(
                p.text(), p.rubricHint(), p.minWords(), p.maxWords(), p.topic(), p.cefrLevel(), p.taskType()),
                java.util.List.of());
        if (p.text() != null && p.text().strip().length() > TEXT_MAX) {
            issues = new java.util.ArrayList<>(issues);
            issues.add(new com.pela.writing.domain.WritingPromptRules.Issue("text", "TEXT_TOO_LONG"));
        }
        if (p.rubricHint() != null && p.rubricHint().length() > HINT_MAX) {
            issues = new java.util.ArrayList<>(issues);
            issues.add(new com.pela.writing.domain.WritingPromptRules.Issue("scoringNote", "SCORING_NOTE_TOO_LONG"));
        }
        if (!issues.isEmpty()) {
            throw new com.pela.shared.domain.exception.ValidationFailedException("VALIDATION_FAILED",
                    "Writing prompt is invalid", issues.stream()
                            .map(i -> java.util.Map.of("field", i.field(), "code", i.code())).toList());
        }
    }

    @Override
    public PromptRow create(NewPrompt prompt, float[] embedding, String embeddingModel) {
        port.insert(prompt, embedding, embeddingModel);
        return port.find(prompt.questionId()).orElseThrow();
    }

    @Override
    public boolean retire(UUID questionId, Instant at) {
        return port.retire(questionId, at);
    }

    @Override
    public java.util.List<String> topics() {
        return port.topics();
    }

    @Override
    public java.util.List<FieldIssue> check(NewPrompt p, java.util.List<String> topics) {
        var issues = new java.util.ArrayList<FieldIssue>();
        com.pela.writing.domain.WritingPromptRules.validate(new com.pela.writing.domain.WritingPromptRules.Draft(
                        p.text(), p.rubricHint(), p.minWords(), p.maxWords(), p.topic(), p.cefrLevel(), p.taskType()),
                topics == null ? java.util.List.of() : topics)
                .forEach(i -> issues.add(new FieldIssue(i.field(), i.code())));
        if (p.text() != null && p.text().strip().length() > TEXT_MAX) {
            issues.add(new FieldIssue("text", "TEXT_TOO_LONG"));
        }
        if (p.rubricHint() != null && p.rubricHint().length() > HINT_MAX) {
            issues.add(new FieldIssue("scoringNote", "SCORING_NOTE_TOO_LONG"));
        }
        return issues;
    }
}
