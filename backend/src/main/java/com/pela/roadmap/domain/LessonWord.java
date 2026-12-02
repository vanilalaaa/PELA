package com.pela.roadmap.domain;

import com.pela.shared.domain.generator.VocabEntry;
import java.util.UUID;

/** Từ của Lesson kèm dữ liệu thẻ học (flashcard). */
public record LessonWord(UUID vocabId, String word, String meaning, String partOfSpeech, String ipa,
        String exampleSentence, String exampleMeaning, String audioUrl, String imageUrl, String topic, String cefrLevel,
        boolean isNewWord) {

    public VocabEntry toEntry() {
        return new VocabEntry(vocabId, word, meaning, exampleSentence, audioUrl, topic, cefrLevel);
    }
}
