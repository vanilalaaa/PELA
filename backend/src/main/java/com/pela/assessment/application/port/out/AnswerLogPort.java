package com.pela.assessment.application.port.out;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** answer_log: đáp án thô của bài kiểm tra (BR-23); is_correct do server tính. Gửi lại cùng answerId thì bỏ qua. */
public interface AnswerLogPort {

    void saveAll(UUID userId, String contextType, UUID contextId, List<LoggedAnswer> answers);

    /** Số câu đúng đã ghi cho lượt (mỗi câu một dòng). */
    int countCorrect(UUID userId, String contextType, UUID contextId);

    record LoggedAnswer(UUID answerId, UUID vocabId, String questionType, Object questionPayload, String userAnswer,
            boolean correct, Instant answeredAt) {
    }
}
