package com.pela.listening.application.port.in;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** UC-11 Practice Listening: chọn topic → bài nghe (theo order_index, không gợi ý), nghe, nộp đáp án theo lô. */
public interface ListeningPracticeUseCase {

    /**
     * @param completedCount số bài của chủ đề learner đã làm ít nhất một lần
     * @param bestStars      sao cao nhất đạt trong các bài của chủ đề; null = chưa làm bài nào
     */
    record TopicItem(String topic, int clipCount, int completedCount, Integer bestStars) {
    }

    /** @param bestStars sao cao nhất learner từng đạt ở bài này; null = chưa làm */
    record ClipItem(UUID clipId, String title, int orderIndex, Integer durationSec, int questionCount,
            Integer bestStars) {
    }

    /**
     * Câu hỏi kèm đáp án và giải thích để app hiện ngay sau từng câu, kể cả offline (Listening.Answer.Explain); điểm
     * vẫn do server chấm lại khi nộp (BR-23).
     *
     * @param evidenceLine chỉ số từ 0 trong transcript của câu thoại làm căn cứ; null = không chỉ ra
     */
    record QuestionView(UUID questionId, String type, String text, List<String> options, String correctAnswer,
            String explanation, Integer evidenceLine) {
    }

    /** Chi tiết bài nghe để làm bài: URL audio ký tạm, câu hỏi kèm đáp án, lời thoại kèm bản dịch. */
    record ClipView(UUID clipId, String title, String topic, String cefrLevel, Integer durationSec, String audioUrl,
            Instant audioUrlExpiresAt, List<QuestionView> questions, List<TranscriptLine> transcript,
            Integer bestStars) {
    }

    record Answer(UUID questionId, String selectedAnswer) {
    }

    /** @param sessionId do client sinh; gửi lại cùng id trả lại đúng kết quả cũ */
    record SubmitCommand(UUID sessionId, UUID clipId, Instant startedAt, List<Answer> answers) {
    }

    record QuestionResult(UUID questionId, String selectedAnswer, String correctAnswer, boolean correct,
            String explanation) {
    }

    record TranscriptLine(String speaker, String en, String vi) {
    }

    /**
     * @param stars        sao của phiên (BR-16)
     * @param previousBest sao tốt nhất trước phiên này (0 nếu chưa làm)
     * @param starsAdded   phần được cộng vào star_total (BR-36)
     */
    record SessionResult(UUID sessionId, UUID clipId, int correctCount, int totalQuestions, int stars,
            int previousBest, int starsAdded, Instant completedAt, List<QuestionResult> results,
            List<TranscriptLine> transcript) {
    }

    List<TopicItem> topics(UUID userId, String level);

    List<ClipItem> clips(UUID userId, String topic, String level);

    ClipView clip(UUID userId, UUID clipId);

    SessionResult submit(UUID userId, SubmitCommand command);

    /** Phiên này của learner đã được ghi chưa (đồng bộ: phân biệt accepted / duplicate). */
    boolean submitted(UUID userId, UUID sessionId);
}
