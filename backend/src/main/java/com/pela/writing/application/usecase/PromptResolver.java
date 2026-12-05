package com.pela.writing.application.usecase;

import com.pela.rag.application.port.in.GetServedPromptUseCase;
import com.pela.rag.application.port.in.ServedPrompt;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.writing.application.port.out.WritingPromptPort;
import com.pela.writing.application.port.out.WritingPromptPort.BankPrompt;
import java.util.UUID;

/** Kiểm và chụp đề theo promptSource (bank | ai_generated | freeform) cho bài nộp và bài nháp. */
final class PromptResolver {

    private final WritingPromptPort prompts;
    private final GetServedPromptUseCase servedPrompts;

    PromptResolver(WritingPromptPort prompts, GetServedPromptUseCase servedPrompts) {
        this.prompts = prompts;
        this.servedPrompts = servedPrompts;
    }

    record ResolvedPrompt(UUID questionId, UUID ragCacheId, String text, Integer minWords, Integer maxWords) {
    }

    ResolvedPrompt resolve(UUID userId, String promptSource, UUID promptQuestionId, UUID ragCacheId) {
        return switch (promptSource) {
            case "freeform" -> null;
            case "bank" -> {
                if (promptQuestionId == null) {
                    throw new ValidationFailedException("VALIDATION_FAILED", "promptQuestionId is required for bank prompts",
                            null);
                }
                BankPrompt bank = prompts.activePrompt(promptQuestionId)
                        .orElseThrow(() -> new NotFoundException("PROMPT_NOT_FOUND", "Writing prompt not found", null));
                yield new ResolvedPrompt(bank.questionId(), null, bank.text(), bank.minWords(), bank.maxWords());
            }
            // UC-24: đề AI nằm ở rag_question_cache, chỉ dùng được nếu đã phát cho chính learner này
            case "ai_generated" -> {
                if (ragCacheId == null) {
                    throw new ValidationFailedException("VALIDATION_FAILED", "ragCacheId is required for AI prompts", null);
                }
                ServedPrompt served = servedPrompts.servedTo(userId, ragCacheId)
                        .orElseThrow(() -> new NotFoundException("PROMPT_NOT_FOUND", "Writing prompt not found", null));
                yield new ResolvedPrompt(null, served.cacheId(), served.promptText(), served.minWords(),
                        served.maxWords());
            }
            default -> throw new ValidationFailedException("VALIDATION_FAILED", "Unknown promptSource", null);
        };
    }

}
