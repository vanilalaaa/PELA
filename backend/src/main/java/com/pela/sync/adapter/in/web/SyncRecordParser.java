package com.pela.sync.adapter.in.web;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonMappingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.challenge.application.port.in.ChallengeUseCase;
import com.pela.listening.application.port.in.ListeningPracticeUseCase;
import com.pela.platform.application.port.in.AppFeedbackUseCase;
import com.pela.roadmap.application.port.in.LessonUseCase;
import com.pela.roadmap.domain.LessonGrading.Attempt;
import com.pela.sync.application.port.in.SyncPushUseCase;
import com.pela.sync.application.port.in.SyncPushUseCase.AppReport;
import com.pela.sync.application.port.in.SyncPushUseCase.ChallengeAnswers;
import com.pela.sync.application.port.in.SyncPushUseCase.InvalidRecord;
import com.pela.sync.application.port.in.SyncPushUseCase.LessonAnswers;
import com.pela.sync.application.port.in.SyncPushUseCase.ListeningAnswers;
import com.pela.sync.application.port.in.SyncPushUseCase.PushRecord;
import com.pela.sync.application.port.in.SyncPushUseCase.RecordError;
import com.pela.sync.application.port.in.SyncPushUseCase.WritingDraft;
import com.pela.sync.application.port.in.SyncPushUseCase.WritingDraftDelete;
import com.pela.writing.application.port.in.WritingDraftUseCase;
import jakarta.validation.Valid;
import jakarta.validation.Validator;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.stereotype.Component;

/**
 * Đọc payload theo {@code kind} với cùng ràng buộc như endpoint tương ứng. Payload sai thì chỉ bản ghi đó bị từ chối.
 * Trường lạ (vd sao, streak client gửi) bị bỏ qua (BR-23, ROB-3).
 */
@Component
public class SyncRecordParser {

    private final ObjectMapper json;
    private final Validator validator;

    public SyncRecordParser(ObjectMapper json, Validator validator) {
        this.json = json;
        this.validator = validator;
    }

    PushRecord parse(UUID id, String kind, JsonNode payload) {
        return switch (kind == null ? "" : kind) {
            case SyncPushUseCase.LESSON -> read(id, kind, payload, LessonPayload.class, p -> new LessonAnswers(id,
                    p.lessonId(), new LessonUseCase.CompleteCommand(p.sessionId(), p.startedAt(), p.completedAt(),
                            p.answers().stream().map(a -> new Attempt(a.questionId(), a.answer(), a.attemptNo()))
                                    .toList())));
            case SyncPushUseCase.CHALLENGE -> read(id, kind, payload, ChallengePayload.class,
                    p -> new ChallengeAnswers(id, new ChallengeUseCase.OfflineCommand(p.sessionId(), p.completedAt(),
                            p.answers().stream()
                                    .map(a -> new ChallengeUseCase.Answer(a.itemId(), a.answer(), a.answeredAt()))
                                    .toList(),
                            p.offlineSession() == null ? null : p.offlineSession().toPort(), true)));
            case SyncPushUseCase.LISTENING -> read(id, kind, payload, ListeningPayload.class,
                    p -> new ListeningAnswers(id, new ListeningPracticeUseCase.SubmitCommand(p.sessionId(), p.clipId(),
                            p.startedAt(), p.answers().stream()
                                    .map(a -> new ListeningPracticeUseCase.Answer(a.questionId(), a.selectedAnswer()))
                                    .toList())));
            case SyncPushUseCase.DRAFT -> read(id, kind, payload, DraftPayload.class, p -> new WritingDraft(id,
                    new WritingDraftUseCase.DraftCommand(p.draftId(), p.promptSource(), p.promptQuestionId(),
                            p.ragCacheId(), p.title(), p.text()), p.baseUpdatedAt()));
            case SyncPushUseCase.DRAFT_DELETE -> read(id, kind, payload, DraftDeletePayload.class,
                    p -> new WritingDraftDelete(id, p.draftId(), p.baseUpdatedAt()));
            case SyncPushUseCase.APP_REPORT -> read(id, kind, payload, AppReportPayload.class,
                    p -> new AppReport(id, new AppFeedbackUseCase.ReportCommand(p.reportId(), p.category(),
                            p.message(), p.source(), p.context(), p.questionId(), p.clipId(),
                            p.screenshotPath())));
            default -> new InvalidRecord(id, kind, new RecordError("UNKNOWN_RECORD_KIND", "Unknown record kind", null,
                    false));
        };
    }

    private <T> PushRecord read(UUID id, String kind, JsonNode payload, Class<T> type,
            Function<T, PushRecord> toRecord) {
        if (payload == null || !payload.isObject()) {
            return invalid(id, kind, "payload", "payload is required");
        }
        T value;
        try {
            value = json.treeToValue(payload, type);
        } catch (JsonMappingException e) {
            // Không trả thông báo của Jackson: có thể chứa nội dung bài viết
            String field = e.getPath().isEmpty() || e.getPath().getFirst().getFieldName() == null ? "payload"
                    : e.getPath().getFirst().getFieldName();
            return invalid(id, kind, field, "invalid value");
        } catch (JsonProcessingException e) {
            return invalid(id, kind, "payload", "invalid value");
        }
        var violation = validator.validate(value).stream()
                .min(Comparator.comparing(v -> v.getPropertyPath().toString()));
        return violation.isPresent()
                ? invalid(id, kind, violation.get().getPropertyPath().toString(), violation.get().getMessage())
                : toRecord.apply(value);
    }

    private static InvalidRecord invalid(UUID id, String kind, String field, String message) {
        return new InvalidRecord(id, kind, new RecordError("VALIDATION_FAILED", "Record payload is invalid",
                List.of(Map.of("field", field, "message", message)), false));
    }

    record LessonPayload(@NotNull UUID lessonId, @NotNull UUID sessionId, Instant startedAt,
            @NotNull Instant completedAt, @NotNull @Size(max = 1000) List<@Valid @NotNull LessonAnswer> answers) {
    }

    record LessonAnswer(@NotNull UUID questionId, @Size(max = 200) String answer, @Min(1) @Max(50) int attemptNo) {
    }

    record ChallengePayload(@NotNull UUID sessionId, @NotNull Instant completedAt,
            @NotNull @Size(max = 100) List<@Valid @NotNull ChallengeAnswer> answers,
            @Valid OfflineSession offlineSession) {
    }

    record ChallengeAnswer(@NotNull UUID itemId, @Size(max = 200) String answer, Instant answeredAt) {
    }

    record OfflineSession(@NotNull @Pattern(regexp = "daily|weekly") String type, @NotNull LocalDate challengeDate,
            @NotNull @Size(min = 1, max = 100) List<@Valid @NotNull OfflineItem> items) {

        ChallengeUseCase.OfflineSession toPort() {
            return new ChallengeUseCase.OfflineSession(type, challengeDate, items.stream()
                    .map(i -> new ChallengeUseCase.OfflineItem(i.itemId(), i.position(), i.vocabId(), i.type(),
                            i.direction(), i.source(), i.prompt(), i.options())).toList());
        }
    }

    record OfflineItem(@NotNull UUID itemId, @NotNull Integer position, @NotNull UUID vocabId, @NotNull String type,
            String direction, @NotNull String source, @NotNull @Size(max = 2000) String prompt,
            @NotNull @Size(max = 50) List<@NotNull @Size(max = 1000) String> options) {
    }

    record ListeningPayload(@NotNull UUID sessionId, @NotNull UUID clipId, Instant startedAt,
            @NotNull @Size(min = 1, max = 50) List<@Valid @NotNull ListeningAnswer> answers) {
    }

    record ListeningAnswer(@NotNull UUID questionId, @NotNull @Size(max = 1) String selectedAnswer) {
    }

    record DraftPayload(@NotNull UUID draftId, @Pattern(regexp = "bank|ai_generated|freeform") String promptSource,
            UUID promptQuestionId, UUID ragCacheId, @Size(max = 1000) String title, @NotNull String text, Instant baseUpdatedAt) {

        @Override
        public String toString() {
            return "DraftPayload[" + draftId + "]";
        }
    }

    record DraftDeletePayload(@NotNull UUID draftId, Instant baseUpdatedAt) {
    }

    record AppReportPayload(@NotNull UUID reportId, String category, String message, String source,
            Map<String, String> context, UUID questionId, UUID clipId, String screenshotPath) {

        @Override
        public String toString() {
            return "AppReportPayload[" + reportId + "]";
        }
    }
}
