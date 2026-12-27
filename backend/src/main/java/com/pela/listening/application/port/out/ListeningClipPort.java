package com.pela.listening.application.port.out;

import com.pela.listening.application.port.in.ListeningClipAdminUseCase.ClipSummary;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Bảng listening_clip + question_bank (question_purpose = listening). */
public interface ListeningClipPort {

    record Line(String speaker, String en, String vi) {
    }

    record StoredQuestion(UUID questionId, String type, String text, List<String> options, String answer,
            String explanation, Integer evidenceLine, String status) {
    }

    /** @param audioPath đường dẫn trong bucket listening-audio; {@code pending://} = chưa có audio */
    record StoredClip(UUID clipId, String title, String topic, String cefrLevel, int orderIndex, String audioPath,
            Integer durationSec, List<Line> transcript, Map<String, String> voices, String ttsModel,
            String audioFormat, String status, Instant retiredAt, List<StoredQuestion> questions) {
    }

    /** Bài nghe learner chọn được: published và đã có audio. */
    record PlayableClip(UUID clipId, String title, int orderIndex, Integer durationSec, int questionCount) {
    }

    record NewQuestion(UUID questionId, String type, String text, List<String> options, String answer,
            String explanation, Integer evidenceLine) {
    }

    record NewClip(UUID clipId, String title, String topic, String cefrLevel, String audioPath, int durationSec,
            List<Line> transcript, Map<String, String> voices, String ttsModel, String audioFormat, UUID importJobId,
            UUID createdBy, Instant createdAt, List<NewQuestion> questions) {
    }

    record ClipChange(String title, List<Line> transcript, Map<String, String> voices, String audioPath,
            Integer durationSec, String ttsModel, String audioFormat) {
    }

    record QuestionChange(UUID questionId, String text, List<String> options, String answer, String explanation,
            Integer evidenceLine) {
    }

    /** @param bestStars sao cao nhất learner đạt trong các bài của topic; null = chưa làm bài nào */
    record TopicProgress(String topic, int clipCount, int completedCount, Integer bestStars) {
    }

    /** Topic có bài nghe chơi được ở cấp này, kèm số bài và tiến độ của learner (chỉ tính bài còn chơi được). */
    List<TopicProgress> topics(UUID userId, String level);

    /** Sắp theo order_index (Listening.Select.Source). */
    List<PlayableClip> playableClips(String topic, String level);

    Optional<StoredClip> find(UUID clipId);

    /** @param sortField thuộc ListeningClipAdminUseCase.SORT_FIELDS; giá trị trống luôn xếp cuối */
    List<ClipSummary> page(String status, String topic, String cefrLevel, String q, String sortField,
            boolean ascending, int offset, int limit);

    long count(String status, String topic, String cefrLevel, String q);

    /** Thêm bài nghe + câu hỏi với order_index = max + 1 trong (cefr_level, topic); trả order_index. */
    int insert(NewClip clip);

    /**
     * Đặt lại {@code order_index} = 1..n theo {@code clipIds} cho các bài published của nhóm; bài retired xếp sau, giữ thứ tự
     * cũ. Khoá nhóm trong transaction. Trả thứ tự published trước khi đổi; rỗng (không ghi gì) khi {@code clipIds} không
     * đúng bằng tập bài published của nhóm.
     */
    Optional<List<UUID>> reorder(String topic, String cefrLevel, List<UUID> clipIds);

    /** Chuyển bài (kèm câu hỏi) sang cuối nhóm {@code topic + cefrLevel}; nhóm cũ dồn {@code order_index} liền mạch. */
    void move(UUID clipId, String topic, String cefrLevel);

    /**
     * Khoá việc sửa bài này tới hết transaction hiện tại. Phải gọi trước khi khoá nhóm ({@link #move}) để không khoá chéo.
     */
    void lockForEdit(UUID clipId);

    void update(UUID clipId, ClipChange change, List<QuestionChange> questions);

    /** id → tiêu đề bài nghe (nhãn đối tượng ở nhật ký, API-70); id không còn thì không có khoá. */
    java.util.Map<UUID, String> titles(java.util.Collection<UUID> clipIds);

    /** Retire bài nghe và câu hỏi của nó; không xoá gì (BR-34). */
    void retire(UUID clipId, Instant at);
}
