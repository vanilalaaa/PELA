package com.pela.writing.application.usecase;

import com.pela.shared.application.usecase.AdminInputs;
import com.pela.shared.domain.Paging;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase;
import com.pela.writing.application.port.out.WritingPromptAdminPort;
import java.time.Instant;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class WritingPromptAdminService implements WritingPromptAdminUseCase {

    static final Set<String> STATUSES = Set.of("active", "retired");
    static final Set<String> LEVELS = Set.of("A1", "A2", "B1", "B2", "C1", "C2");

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
        String q = f.q() == null || f.q().isBlank() ? null : f.q().strip();
        return new PromptPage(port.page(f.status(), f.topic(), f.cefrLevel(), q, Paging.offset(f.page(), f.limit()),
                f.limit()), f.page(), f.limit(), port.count(f.status(), f.topic(), f.cefrLevel(), q));
    }

    @Override
    public Optional<PromptRow> find(UUID questionId) {
        return port.find(questionId);
    }

    @Override
    public PromptRow update(UUID questionId, PromptEdit edit) {
        port.update(questionId, edit);
        return port.find(questionId)
                .orElseThrow(() -> new NotFoundException("QUESTION_NOT_FOUND", "Question not found", null));
    }

    @Override
    public boolean retire(UUID questionId, Instant at) {
        return port.retire(questionId, at);
    }
}
