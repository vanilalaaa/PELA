package com.pela.sync.application.usecase;

import com.pela.challenge.application.port.in.ChallengeUseCase;
import com.pela.gamification.application.port.in.LearnerStatsUseCase;
import com.pela.gamification.application.port.in.StreakUseCase;
import com.pela.listening.application.port.in.ListeningPracticeUseCase;
import com.pela.platform.application.port.in.AppFeedbackUseCase;
import com.pela.roadmap.application.port.in.LessonUseCase;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.domain.exception.PelaException;
import com.pela.shared.domain.exception.ServiceUnavailableException;
import com.pela.shared.domain.exception.TooManyRequestsException;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.sync.application.port.in.SyncPushUseCase;
import com.pela.sync.application.port.out.SyncLogPort;
import com.pela.sync.application.port.out.SyncLogPort.StreakExclusion;
import com.pela.writing.application.port.in.WritingDraftUseCase;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class SyncPushService implements SyncPushUseCase {

    static final String BATCH_MAX = "sync.batch_max";
    static final String CLOCK_SKEW_MINUTES = "sync.clock_skew_minutes";

    private static final Logger log = LoggerFactory.getLogger(SyncPushService.class);

    private final LessonUseCase lessons;
    private final ChallengeUseCase challenges;
    private final ListeningPracticeUseCase listening;
    private final WritingDraftUseCase drafts;
    private final AppFeedbackUseCase feedback;
    private final LearnerStatsUseCase stats;
    private final StreakUseCase streaks;
    private final SyncLogPort logs;
    private final SettingsPort settings;
    private final ClockPort clock;
    private final IdGeneratorPort ids;

    public SyncPushService(LessonUseCase lessons, ChallengeUseCase challenges, ListeningPracticeUseCase listening,
            WritingDraftUseCase drafts, AppFeedbackUseCase feedback, LearnerStatsUseCase stats, StreakUseCase streaks,
            SyncLogPort logs, SettingsPort settings, ClockPort clock, IdGeneratorPort ids) {
        this.lessons = lessons;
        this.challenges = challenges;
        this.listening = listening;
        this.drafts = drafts;
        this.feedback = feedback;
        this.stats = stats;
        this.streaks = streaks;
        this.logs = logs;
        this.settings = settings;
        this.clock = clock;
        this.ids = ids;
    }

    @Override
    public PushResult push(UUID userId, PushCommand command) {
        validate(command);
        Instant startedAt = clock.now();
        // Đọc mốc trước khi ghi dòng của lần này
        Instant baseline = logs.lastDrainedAt(userId, command.deviceId()).orElse(null);
        UUID syncId = ids.newId();
        logs.start(syncId, userId, command.deviceId(), startedAt, command.records().size(), command.hasMore());

        Batch batch = new Batch(userId, baseline, Duration.ofMinutes(settings.requiredInt(CLOCK_SKEW_MINUTES)),
                new ArrayList<>());
        List<RecordResult> results = command.records().stream().map(r -> process(batch, r)).toList();

        int synced = (int) results.stream().filter(r -> r.status() != RecordStatus.REJECTED).count();
        String status = synced == results.size() ? "success" : synced == 0 ? "failed" : "partial";
        Instant completedAt = clock.now();
        logs.finish(syncId, status, synced, completedAt, batch.exclusions());
        var streak = streaks.streak(userId);
        return new PushResult(syncId, status, synced, startedAt, completedAt, results,
                new Canonical(stats.stats(userId).starTotal(), streak.currentStreak(), streak.longestStreak(),
                        streak.lastActiveDate()));
    }

    private record Batch(UUID userId, Instant baseline, Duration skew, List<StreakExclusion> exclusions) {

        /** K36: thiết bị đã gửi hết outbox ở mốc, nên bài làm trước mốc mà giờ mới gửi là giờ bị chỉnh lùi. */
        boolean countsStreak(Instant completedAt) {
            return baseline == null || !completedAt.isBefore(baseline.minus(skew));
        }
    }

    private void validate(PushCommand c) {
        int max = settings.requiredInt(BATCH_MAX);
        if (c.records().size() > max) {
            throw invalid("records", "at most " + max + " records per batch");
        }
        Set<UUID> seen = new HashSet<>();
        for (PushRecord r : c.records()) {
            if (!seen.add(r.id())) {
                throw invalid("records.id", "id must be unique in the batch");
            }
        }
    }

    private static ValidationFailedException invalid(String field, String message) {
        return new ValidationFailedException("VALIDATION_FAILED", message,
                List.of(Map.of("field", field, "message", message)));
    }

    /** Mỗi use case tự mở transaction của nó: bản ghi lỗi chỉ rollback chính nó. */
    private RecordResult process(Batch batch, PushRecord r) {
        try {
            return switch (r) {
                case LessonAnswers x -> lesson(batch, x);
                case ChallengeAnswers x -> challenge(batch, x);
                case ListeningAnswers x -> listening(batch.userId(), x);
                case WritingDraft x -> draft(batch.userId(), x);
                case WritingDraftDelete x -> draftDelete(batch.userId(), x);
                case AppReport x -> appReport(batch.userId(), x);
                case InvalidRecord x -> rejected(x, x.error());
            };
        } catch (PelaException e) {
            boolean retryable = e instanceof ServiceUnavailableException || e instanceof TooManyRequestsException;
            return rejected(r, new RecordError(e.code(), e.getMessage(), e.details(), retryable));
        } catch (RuntimeException e) {
            // Chỉ ghi loại lỗi: thông báo của DB có thể chứa nội dung bài viết
            log.error("Sync record failed: kind={} id={} error={}", r.kind(), r.id(), e.getClass().getName());
            return rejected(r, new RecordError("INTERNAL_ERROR", "Unexpected server error", null, true));
        }
    }

    private RecordResult lesson(Batch batch, LessonAnswers r) {
        var c = r.command();
        boolean countStreak = batch.countsStreak(c.completedAt());
        var done = lessons.complete(batch.userId(), r.lessonId(), new LessonUseCase.CompleteCommand(c.sessionId(),
                c.startedAt(), c.completedAt(), c.answers(), countStreak));
        noteExclusion(batch, countStreak || done.duplicate(), c.sessionId(), c.completedAt());
        return result(r, status(done.duplicate()), new Outcome(done.correctCount(), done.totalCount(),
                done.starsEarned(), done.starsAdded(), done.duplicate() ? null : countStreak, done.newBadgeIds(),
                done.unlockedTopicIds(), null));
    }

    private RecordResult challenge(Batch batch, ChallengeAnswers r) {
        var c = r.command();
        boolean countStreak = batch.countsStreak(c.completedAt());
        var done = challenges.completeOffline(batch.userId(), new ChallengeUseCase.OfflineCommand(c.sessionId(),
                c.completedAt(), c.answers(), c.offlineSession(), countStreak));
        boolean duplicate = done.alreadyCompleted();
        noteExclusion(batch, countStreak || duplicate, c.sessionId(), c.completedAt());
        // Trùng ngày với phiên khác (BR-5): outcome là kết quả phiên đó, phiên này không cộng sao nào
        int added = done.sessionId().equals(c.sessionId()) ? done.starsEarned() : 0;
        return result(r, status(duplicate), new Outcome(done.correctCount(), done.totalCount(), done.starsEarned(),
                added, duplicate ? null : countStreak, done.newBadgeIds(), done.unlockedTopicIds(), null));
    }

    private static void noteExclusion(Batch batch, boolean counted, UUID sessionId, Instant completedAt) {
        if (!counted) {
            batch.exclusions().add(new StreakExclusion(sessionId, completedAt, batch.baseline()));
        }
    }

    private RecordResult listening(UUID userId, ListeningAnswers r) {
        boolean duplicate = listening.submitted(userId, r.command().sessionId());
        var done = listening.submit(userId, r.command());
        return result(r, status(duplicate), new Outcome(done.correctCount(), done.totalQuestions(), done.stars(),
                done.starsAdded(), null, null, null, null));
    }

    /** Chưa có thì tạo; có rồi thì ghi đè theo K31 (bản thua giữ ở sync_conflict). */
    private RecordResult draft(UUID userId, WritingDraft r) {
        var c = r.command();
        var created = drafts.create(userId, c);
        if (created.created()) {
            return result(r, RecordStatus.ACCEPTED, draftOutcome(created.draft()));
        }
        // Client chưa từng thấy bản trên server: mọi bản khác nội dung đều là xung đột
        Instant base = r.baseUpdatedAt() == null ? Instant.EPOCH : r.baseUpdatedAt();
        var updated = drafts.update(userId, c.draftId(), c.title(), c.text(), base);
        boolean unchanged = updated.draft().updatedAt().equals(created.draft().updatedAt());
        return result(r, updated.conflict() ? RecordStatus.CONFLICT : status(unchanged), draftOutcome(updated.draft()));
    }

    private RecordResult draftDelete(UUID userId, WritingDraftDelete r) {
        return result(r, switch (drafts.delete(userId, r.draftId(), r.baseUpdatedAt())) {
            case DELETED -> RecordStatus.ACCEPTED;
            case CONFLICT -> RecordStatus.CONFLICT;
            case NOT_FOUND -> RecordStatus.DUPLICATE;
        }, null);
    }

    private static Outcome draftOutcome(WritingDraftUseCase.DraftView draft) {
        return new Outcome(null, null, null, null, null, null, null, draft.updatedAt());
    }

    private RecordResult appReport(UUID userId, AppReport r) {
        boolean duplicate = feedback.reported(userId, r.command().reportId());
        feedback.report(userId, r.command());
        return result(r, status(duplicate), null);
    }

    private static RecordStatus status(boolean duplicate) {
        return duplicate ? RecordStatus.DUPLICATE : RecordStatus.ACCEPTED;
    }

    private static RecordResult result(PushRecord r, RecordStatus status, Outcome outcome) {
        return new RecordResult(r.id(), r.kind(), status, outcome, null);
    }

    private static RecordResult rejected(PushRecord r, RecordError error) {
        return new RecordResult(r.id(), r.kind(), RecordStatus.REJECTED, null, error);
    }
}
