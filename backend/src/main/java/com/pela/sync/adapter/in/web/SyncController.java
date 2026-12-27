package com.pela.sync.adapter.in.web;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.JsonNode;
import com.pela.shared.adapter.in.web.CurrentUserId;
import com.pela.sync.application.port.in.SyncPullUseCase;
import com.pela.sync.application.port.in.SyncPullUseCase.PullResult;
import com.pela.sync.application.port.in.SyncPushUseCase;
import com.pela.sync.application.port.in.SyncPushUseCase.Canonical;
import com.pela.sync.application.port.in.SyncPushUseCase.Outcome;
import com.pela.sync.application.port.in.SyncPushUseCase.PushCommand;
import com.pela.sync.application.port.in.SyncPushUseCase.PushResult;
import com.pela.sync.application.port.in.SyncPushUseCase.RecordError;
import com.pela.sync.application.port.in.SyncPushUseCase.RecordResult;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** UC-14: đồng bộ offline (ADR 0014). Chỉ map request ↔ use case. */
@RestController
@RequestMapping("/v1/sync")
public class SyncController {

    private final SyncPushUseCase push;
    private final SyncPullUseCase pull;
    private final SyncRecordParser parser;

    public SyncController(SyncPushUseCase push, SyncPullUseCase pull, SyncRecordParser parser) {
        this.push = push;
        this.pull = pull;
        this.parser = parser;
    }

    @PostMapping("/push")
    public PushResponse push(@CurrentUserId UUID userId, @Valid @RequestBody PushRequest body) {
        return PushResponse.of(push.push(userId, new PushCommand(body.deviceId(), body.hasMore(),
                body.records().stream().map(r -> parser.parse(r.id(), r.kind(), r.payload())).toList())));
    }

    @GetMapping("/pull")
    public PullResult pull(@CurrentUserId UUID userId, @RequestParam(required = false) String since,
            @RequestParam(defaultValue = "500") int limit) {
        return pull.pull(userId, since, limit);
    }

    public record PushRequest(@NotBlank @Size(max = 100) String deviceId, @NotNull Boolean hasMore,
            @NotNull List<@Valid @NotNull RecordRequest> records) {

        @Override
        public String toString() {
            return "PushRequest[...]";
        }
    }

    public record RecordRequest(@NotNull UUID id, String kind, JsonNode payload) {

        @Override
        public String toString() {
            return "RecordRequest[" + id + "]";
        }
    }

    public record RecordResponse(UUID id, String kind, String status, OutcomeResponse outcome, RecordError error) {

        static RecordResponse of(RecordResult r) {
            return new RecordResponse(r.id(), r.kind(), r.status().name().toLowerCase(Locale.ROOT),
                    r.outcome() == null ? null : OutcomeResponse.of(r.outcome()), r.error());
        }
    }

    /** Trường không áp dụng cho loại bản ghi thì không có trong JSON. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record OutcomeResponse(Integer correctCount, Integer totalCount, Integer starsEarned, Integer starsAdded,
            Boolean streakCounted, List<UUID> newBadgeIds, List<UUID> unlockedTopicIds, Instant updatedAt) {

        static OutcomeResponse of(Outcome o) {
            return new OutcomeResponse(o.correctCount(), o.totalCount(), o.starsEarned(), o.starsAdded(),
                    o.streakCounted(), o.newBadgeIds(), o.unlockedTopicIds(), o.updatedAt());
        }
    }

    public record PushResponse(UUID syncId, String status, int recordsSynced, Instant syncStartedAt,
            Instant syncCompletedAt, List<RecordResponse> results, Canonical canonical) {

        static PushResponse of(PushResult r) {
            return new PushResponse(r.syncId(), r.status(), r.recordsSynced(), r.syncStartedAt(), r.syncCompletedAt(),
                    r.results().stream().map(RecordResponse::of).toList(), r.canonical());
        }
    }
}
