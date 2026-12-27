package com.pela.admin.adapter.out.extraction;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;

/**
 * Output JSON của prompt writing_extraction v1 (khớp response_schema ở V32). LlmPort parse và chạy Bean Validation;
 * không khớp → INVALID_JSON, không dùng output. prompt_text được phép rỗng: use case bỏ đề đó và ghi cảnh báo.
 */
record ExtractionResponse(@NotNull @Valid List<@NotNull @Valid Item> prompts) {

    record Item(
            @JsonProperty("prompt_text") @NotNull String promptText,
            @JsonProperty("task_type") @NotNull @Pattern(regexp = "paragraph|email|essay") String taskType,
            @NotNull String topic,
            @JsonProperty("cefr_level") @NotNull @Pattern(regexp = "A1|A2|B1|B2|C1|C2") String cefrLevel,
            @JsonProperty("min_words") @NotNull Integer minWords,
            @JsonProperty("max_words") @NotNull Integer maxWords,
            @JsonProperty("scoring_note") @NotNull String scoringNote,
            @JsonProperty("scoring_note_source") @NotNull @Pattern(regexp = "file|ai_suggested") String scoringNoteSource,
            @NotNull Integer order) {
    }
}
