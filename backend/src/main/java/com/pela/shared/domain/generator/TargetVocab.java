package com.pela.shared.domain.generator;

import java.util.Objects;

/** Một mục từ mục tiêu cần sinh câu hỏi, kèm nhãn nguồn chọn từ (vd. {@code due_review}, {@code weak}, {@code new_vocab}). */
public record TargetVocab(VocabEntry vocab, String source) {

    public TargetVocab {
        Objects.requireNonNull(vocab, "vocab must not be null");
    }

    public TargetVocab(VocabEntry vocab) {
        this(vocab, null);
    }
}
