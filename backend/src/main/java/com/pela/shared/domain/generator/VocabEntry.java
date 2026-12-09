package com.pela.shared.domain.generator;

import java.util.Objects;
import java.util.UUID;

/** Dữ liệu từ vựng đầu vào cho bộ sinh câu hỏi theo luật và bộ chấm đáp án (SRS 4.1.11). */
public record VocabEntry(
        UUID vocabId,
        String word,
        String meaning,
        String exampleSentence,
        String audioUrl,
        String topic,
        String cefrLevel) {

    public VocabEntry {
        Objects.requireNonNull(vocabId, "vocabId must not be null");
        Objects.requireNonNull(word, "word must not be null");
        Objects.requireNonNull(meaning, "meaning must not be null");
    }
}
