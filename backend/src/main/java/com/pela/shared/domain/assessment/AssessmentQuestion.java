package com.pela.shared.domain.assessment;

import com.pela.shared.domain.generator.GeneratedItem;
import com.pela.shared.domain.generator.GradableQuestionSpec;
import com.pela.shared.domain.generator.McqDirection;
import com.pela.shared.domain.generator.QuestionType;
import com.pela.shared.domain.generator.RuleBasedItemGenerator;
import com.pela.shared.domain.generator.VocabEntry;
import java.util.List;
import java.util.UUID;

/**
 * Câu hỏi đã phát của bài kiểm tra online (Placement, Level-Up), lưu ở cột {@code questions} của attempt kèm bản sao
 * từ vựng để server chấm lại từ đáp án thô (BR-23). Không gửi {@code correctAnswer} và từ vựng cho client.
 */
public record AssessmentQuestion(UUID questionId, int position, UUID vocabId, String type, String direction,
        String prompt, List<String> options, String hint, Integer answerLength, String correctAnswer, String word,
        String meaning, String exampleSentence, String audioUrl) {

    public AssessmentQuestion {
        options = options == null ? List.of() : List.copyOf(options);
    }

    public static AssessmentQuestion of(GeneratedItem item, VocabEntry vocab) {
        return new AssessmentQuestion(item.questionId(), item.position(), item.vocabId(), item.type().code(),
                item.direction() == null ? null : item.direction().name(), item.prompt(), item.options(),
                item.hint(), item.answerLength(), item.correctAnswer(), vocab.word(), vocab.meaning(),
                vocab.exampleSentence(), item.audioUrl());
    }

    public boolean isCorrect(String userAnswer) {
        GradableQuestionSpec spec = new GradableQuestionSpec(QuestionType.fromCode(type),
                direction == null ? null : McqDirection.valueOf(direction), options);
        VocabEntry vocab = new VocabEntry(vocabId, word, meaning, exampleSentence, null, null, null);
        return RuleBasedItemGenerator.gradeItemAnswer(spec, vocab, userAnswer);
    }
}
