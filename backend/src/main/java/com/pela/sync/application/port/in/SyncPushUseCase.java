package com.pela.sync.application.port.in;

import com.pela.challenge.application.port.in.ChallengeUseCase;
import com.pela.listening.application.port.in.ListeningPracticeUseCase;
import com.pela.platform.application.port.in.AppFeedbackUseCase;
import com.pela.roadmap.application.port.in.LessonUseCase;
import com.pela.writing.application.port.in.WritingDraftUseCase;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * UC-14, ADR 0014: đẩy một lô bản ghi outbox. Mỗi bản ghi đi qua đúng use case của endpoint tương ứng (cùng luật, cùng
 * tính idempotent); bản ghi lỗi không ảnh hưởng bản ghi khác. Star, streak, SM-2 luôn do server tính lại (BR-23).
 */
public interface SyncPushUseCase {

    String LESSON = "lesson_answers";
    String CHALLENGE = "challenge_answers";
    String LISTENING = "listening_answers";
    String DRAFT = "writing_draft";
    String DRAFT_DELETE = "writing_draft_delete";
    String APP_REPORT = "app_report";

    PushResult push(UUID userId, PushCommand command);

    /** @param hasMore outbox còn bản ghi ngoài lô này; false và lô không có lỗi thì thành mốc của thiết bị (K36) */
    record PushCommand(String deviceId, boolean hasMore, List<PushRecord> records) {

        @Override
        public String toString() {
            return "PushCommand[records=" + records.size() + "]";
        }
    }

    sealed interface PushRecord {

        /** Id dòng outbox, chỉ để khớp kết quả; chống trùng bằng id nghiệp vụ trong payload. */
        UUID id();

        String kind();
    }

    record LessonAnswers(UUID id, UUID lessonId, LessonUseCase.CompleteCommand command) implements PushRecord {
        @Override
        public String kind() {
            return LESSON;
        }
    }

    record ChallengeAnswers(UUID id, ChallengeUseCase.OfflineCommand command) implements PushRecord {
        @Override
        public String kind() {
            return CHALLENGE;
        }
    }

    record ListeningAnswers(UUID id, ListeningPracticeUseCase.SubmitCommand command) implements PushRecord {
        @Override
        public String kind() {
            return LISTENING;
        }
    }

    /** @param baseUpdatedAt updatedAt client từng thấy; null = chưa từng thấy bản trên server */
    record WritingDraft(UUID id, WritingDraftUseCase.DraftCommand command, Instant baseUpdatedAt)
            implements PushRecord {
        @Override
        public String kind() {
            return DRAFT;
        }

        @Override
        public String toString() {
            return "WritingDraft[" + id + "]";
        }
    }

    /** @param baseUpdatedAt updatedAt client đã thấy; null = xoá không so (client cũ, hoặc chưa từng thấy bản trên server) */
    record WritingDraftDelete(UUID id, UUID draftId, Instant baseUpdatedAt) implements PushRecord {
        @Override
        public String kind() {
            return DRAFT_DELETE;
        }
    }

    record AppReport(UUID id, AppFeedbackUseCase.ReportCommand command) implements PushRecord {
        @Override
        public String kind() {
            return APP_REPORT;
        }

        @Override
        public String toString() {
            return "AppReport[" + id + "]";
        }
    }

    /** Payload không đọc được hoặc loại lạ: trả rejected với đúng lỗi này. */
    record InvalidRecord(UUID id, String kind, RecordError error) implements PushRecord {
    }

    enum RecordStatus { ACCEPTED, DUPLICATE, CONFLICT, REJECTED }

    /** @param retryable true chỉ khi lỗi tạm thời ở server */
    record RecordError(String code, String message, Object details, boolean retryable) {
    }

    /** Giá trị chuẩn để ghi đè giá trị tạm trên máy; null = không có với loại bản ghi này. */
    record Outcome(Integer correctCount, Integer totalCount, Integer starsEarned, Integer starsAdded,
            Boolean streakCounted, List<UUID> newBadgeIds, List<UUID> unlockedTopicIds, Instant updatedAt) {
    }

    record RecordResult(UUID id, String kind, RecordStatus status, Outcome outcome, RecordError error) {
    }

    record Canonical(int starTotal, int currentStreak, int longestStreak, LocalDate lastActiveDate) {
    }

    record PushResult(UUID syncId, String status, int recordsSynced, Instant syncStartedAt, Instant syncCompletedAt,
            List<RecordResult> results, Canonical canonical) {
    }
}
