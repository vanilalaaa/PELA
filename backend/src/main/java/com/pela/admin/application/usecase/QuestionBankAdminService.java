package com.pela.admin.application.usecase;

import com.pela.admin.application.port.in.QuestionBankAdminUseCase;
import com.pela.listening.application.port.in.ListeningClipAdminUseCase;
import com.pela.listening.application.port.in.ListeningClipAdminUseCase.ClipFilter;
import com.pela.rag.application.port.in.EmbedWritingPromptUseCase;
import com.pela.rag.application.port.in.ExpireRagCacheUseCase;
import com.pela.shared.application.port.out.AdminAuditPort;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.application.usecase.AdminInputs;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase.PromptEdit;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase.PromptFilter;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase.PromptRow;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class QuestionBankAdminService implements QuestionBankAdminUseCase {

    static final int TEXT_MAX = 2000;
    static final int HINT_MAX = 500;
    static final int WORDS_MAX = 1000;
    private static final String TARGET = "question_bank";

    private final WritingPromptAdminUseCase writing;
    private final ListeningClipAdminUseCase listening;
    private final EmbedWritingPromptUseCase embedding;
    private final ExpireRagCacheUseCase ragCache;
    private final AdminAuditPort audit;
    private final TransactionPort tx;
    private final ClockPort clock;

    public QuestionBankAdminService(WritingPromptAdminUseCase writing, ListeningClipAdminUseCase listening,
            EmbedWritingPromptUseCase embedding, ExpireRagCacheUseCase ragCache, AdminAuditPort audit,
            TransactionPort tx, ClockPort clock) {
        this.writing = writing;
        this.listening = listening;
        this.embedding = embedding;
        this.ragCache = ragCache;
        this.audit = audit;
        this.tx = tx;
        this.clock = clock;
    }

    @Override
    public BankPage list(BankQuery q) {
        String skill = q.skill() == null ? "writing" : q.skill();
        if (q.status() != null && !q.status().equals("active") && !q.status().equals("retired")) {
            throw AdminInputs.invalid("status", "status must be active or retired");
        }
        if (skill.equals("writing")) {
            var page = writing.list(new PromptFilter(q.status(), q.topic(), q.cefrLevel(), q.q(), q.page(),
                    q.limit()));
            return new BankPage(page.items().stream().map(p -> new BankItem(p.questionId(), "writing", p.text(),
                    p.taskType(), p.topic(), p.cefrLevel(), p.status(), 1, p.createdAt(), p.retiredAt())).toList(),
                    page.page(), page.limit(), page.total());
        }
        if (skill.equals("listening")) {
            String status = q.status() == null ? null : q.status().equals("active") ? "published" : "retired";
            var page = listening.list(new ClipFilter(status, q.topic(), q.cefrLevel(), q.q(), q.page(), q.limit()));
            return new BankPage(page.items().stream().map(c -> new BankItem(c.clipId(), "listening", c.title(), null,
                    c.topic(), c.cefrLevel(), c.status().equals("published") ? "active" : "retired",
                    c.questionCount(), c.createdAt(), c.retiredAt())).toList(), page.page(), page.limit(),
                    page.total());
        }
        throw AdminInputs.invalid("skill", "skill must be writing or listening");
    }

    @Override
    public BankItemDetail detail(UUID itemId) {
        Optional<PromptRow> prompt = writing.find(itemId);
        if (prompt.isPresent()) {
            return new BankItemDetail(itemId, "writing", prompt.get(), null);
        }
        try {
            return new BankItemDetail(itemId, "listening", null, listening.detail(itemId));
        } catch (NotFoundException e) {
            throw notFound();
        }
    }

    @Override
    public BankItemDetail update(UUID adminId, UUID itemId, PromptEdit edit) {
        PromptRow before = writingOnly(itemId);
        if (before.status().equals("retired")) {
            throw new ConflictException("QUESTION_RETIRED", "Retired questions cannot be edited", null);
        }
        PromptEdit e = validated(edit, before);
        boolean textChanged = e.text() != null && !e.text().equals(before.text());
        return tx.inTransaction(() -> {
            PromptRow after = writing.update(itemId, e);
            int expired = 0;
            if (textChanged) {
                embedding.reembed(itemId);
                expired = ragCache.expireBySourceTemplate(itemId);
            }
            Map<String, Object> detail = new LinkedHashMap<>();
            detail.put("before", snapshot(before));
            detail.put("after", snapshot(after));
            detail.put("ragCacheExpired", expired);
            audit.record(adminId, "question.update", TARGET, itemId.toString(), detail);
            return new BankItemDetail(itemId, "writing", writing.find(itemId).orElse(after), null);
        });
    }

    @Override
    public BankItemDetail retire(UUID adminId, UUID itemId) {
        Optional<PromptRow> prompt = writing.find(itemId);
        if (prompt.isEmpty()) {
            try {
                return new BankItemDetail(itemId, "listening", null, listening.retire(adminId, itemId));
            } catch (NotFoundException e) {
                throw notFound();
            }
        }
        if (prompt.get().status().equals("retired")) {
            return new BankItemDetail(itemId, "writing", prompt.get(), null);
        }
        return tx.inTransaction(() -> {
            writing.retire(itemId, clock.now());
            int expired = ragCache.expireBySourceTemplate(itemId);
            audit.record(adminId, "question.retire", TARGET, itemId.toString(), Map.of(
                    "before", Map.of("status", "active"), "after", Map.of("status", "retired"),
                    "ragCacheExpired", expired));
            return new BankItemDetail(itemId, "writing", writing.find(itemId).orElseThrow(), null);
        });
    }

    private PromptRow writingOnly(UUID itemId) {
        Optional<PromptRow> prompt = writing.find(itemId);
        if (prompt.isPresent()) {
            return prompt.get();
        }
        try {
            listening.detail(itemId);
        } catch (NotFoundException e) {
            throw notFound();
        }
        throw new ConflictException("EDIT_LISTENING_VIA_CLIP",
                "Listening clips are edited via /admin/listening/clips/{clipId}", Map.of("clipId", itemId));
    }

    static PromptEdit validated(PromptEdit e, PromptRow before) {
        String text = e.text() == null ? null : e.text().strip();
        if (text != null && (text.isEmpty() || text.length() > TEXT_MAX)) {
            throw AdminInputs.invalid("text", "text must be 1.." + TEXT_MAX + " characters");
        }
        if (e.rubricHint() != null && e.rubricHint().length() > HINT_MAX) {
            throw AdminInputs.invalid("rubricHint", "rubricHint must be at most " + HINT_MAX + " characters");
        }
        Integer min = e.minWords() != null ? e.minWords() : before.minWords();
        Integer max = e.maxWords() != null ? e.maxWords() : before.maxWords();
        if (min != null && (min < 1 || min > WORDS_MAX) || max != null && (max < 1 || max > WORDS_MAX)) {
            throw AdminInputs.invalid("minWords", "word limits must be 1.." + WORDS_MAX);
        }
        if (min != null && max != null && min > max) {
            throw AdminInputs.invalid("minWords", "minWords must not exceed maxWords");
        }
        return new PromptEdit(text, e.minWords(), e.maxWords(), e.rubricHint());
    }

    private static Map<String, Object> snapshot(PromptRow p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("text", p.text());
        m.put("minWords", p.minWords());
        m.put("maxWords", p.maxWords());
        m.put("rubricHint", p.rubricHint());
        return m;
    }

    private static NotFoundException notFound() {
        return new NotFoundException("QUESTION_NOT_FOUND", "Question bank item not found", null);
    }
}
