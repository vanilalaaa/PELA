package com.pela.sync.application.usecase;

import com.pela.identity.application.port.in.LearnerLevelUseCase;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.SyncTablePort;
import com.pela.shared.application.port.out.SyncTablePort.SyncRow;
import com.pela.shared.application.port.out.SyncTablePort.SyncScope;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.srs.application.port.in.ReviewPoolQueryUseCase;
import com.pela.sync.application.port.in.SyncPullUseCase;
import com.pela.sync.application.port.out.SyncChangePort;
import com.pela.sync.application.port.out.SyncChangePort.Tombstone;
import com.pela.sync.domain.SyncCursor;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
public class SyncPullService implements SyncPullUseCase {

    static final String TOMBSTONE_RETENTION_DAYS = "sync.tombstone_retention_days";
    static final int MAX_LIMIT = 1000;
    static final int MAX_CURSOR_LENGTH = 500;

    /** Thứ tự kéo: từ vựng và Topic trước để dòng con luôn tham chiếu được dòng cha. */
    static final List<String> TABLES = List.of("vocabulary", "topic", "lesson", "lessonVocab", "lessonProgress",
            "topicProgress", "reviewCard", "listeningClip", "writingDraft", "streak", "userStats");

    private final Map<String, SyncTablePort> tables;
    private final SyncChangePort changes;
    private final SyncConfigReader config;
    private final LearnerLevelUseCase levels;
    private final ReviewPoolQueryUseCase cards;
    private final SettingsPort settings;
    private final ClockPort clock;

    public SyncPullService(List<SyncTablePort> tables, SyncChangePort changes, SyncConfigReader config,
            LearnerLevelUseCase levels, ReviewPoolQueryUseCase cards, SettingsPort settings, ClockPort clock) {
        this.tables = tables.stream().collect(Collectors.toMap(SyncTablePort::table, Function.identity()));
        if (!this.tables.keySet().equals(Set.copyOf(TABLES))) {
            throw new IllegalStateException("Sync tables do not match the contract: " + this.tables.keySet());
        }
        this.changes = changes;
        this.config = config;
        this.levels = levels;
        this.cards = cards;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public PullResult pull(UUID userId, String encoded, int limit) {
        if (limit < 1 || limit > MAX_LIMIT) {
            throw invalid("limit", "must be between 1 and " + MAX_LIMIT);
        }
        if (encoded != null && encoded.length() > MAX_CURSOR_LENGTH) {
            throw invalid("since", "must be at most " + MAX_CURSOR_LENGTH + " characters");
        }
        String level = levels.currentLevel(userId).orElseThrow(() -> new ConflictException("ONBOARDING_INCOMPLETE",
                "Learner has no CEFR level yet", null)).name();
        Instant now = clock.now();
        boolean firstPull = encoded == null || encoded.isBlank();
        SyncCursor previous = firstPull ? null
                : SyncCursor.decode(encoded).filter(c -> usable(c, userId, level, now)).orElse(null);
        boolean firstPage = previous == null || previous.finished();
        Config current = config.current(userId);
        // Mốc phải chụp trước khi đọc dữ liệu: thay đổi xen giữa sẽ được trả lại ở lần kéo sau
        SyncCursor page = firstPage
                ? new SyncCursor(userId, level, previous == null ? null : previous.until(), changes.horizon(), 0, "",
                        current.version(), now)
                : previous;
        boolean sendConfig = firstPage && (previous == null || !previous.configVersion().equals(current.version()));

        Collected collected = collect(page, limit);
        return new PullResult(collected.next().encode(), !collected.next().finished(), previous == null && !firstPull,
                sendConfig ? current : null, collected.changes());
    }

    private static ValidationFailedException invalid(String field, String message) {
        return new ValidationFailedException("VALIDATION_FAILED", field + " " + message,
                List.of(Map.of("field", field, "message", message)));
    }

    private boolean usable(SyncCursor c, UUID userId, String level, Instant now) {
        return c.userId().equals(userId)
                && c.cefrLevel().equals(level) // Đổi cấp thì phạm vi nội dung đổi: kéo lại toàn bộ
                && c.table() <= TABLES.size()
                && !c.startedAt().isBefore(now.minus(Duration.ofDays(settings.requiredInt(TOMBSTONE_RETENTION_DAYS))))
                && !changes.isAhead(c.until());
    }

    private record Collected(SyncCursor next, Map<String, TableChanges> changes) {
    }

    private Collected collect(SyncCursor page, int limit) {
        Map<String, TableChanges> result = new LinkedHashMap<>();
        TABLES.forEach(t -> result.put(t, new TableChanges(List.of(), new ArrayList<>(), new ArrayList<>())));
        SyncScope scope = new SyncScope(page.userId(), page.cefrLevel(), page.since(),
                cards.cardVocabIds(page.userId(), null),
                page.since() == null ? List.of() : cards.cardVocabIds(page.userId(), page.since()));
        int remaining = limit;
        String after = page.afterId();
        for (int t = page.table(); t < TABLES.size(); t++) {
            // Lấy dư một dòng để biết còn trang sau
            List<SyncRow> rows = tables.get(TABLES.get(t)).changes(scope, after, remaining + 1);
            TableChanges target = result.get(TABLES.get(t));
            for (SyncRow row : rows.subList(0, Math.min(rows.size(), remaining))) {
                if (row.value() == null) {
                    target.deleted().add(row.id());
                } else {
                    target.updated().add(row.value());
                }
                after = row.id();
            }
            if (rows.size() > remaining) {
                return new Collected(at(page, t, after), result);
            }
            remaining -= rows.size();
            after = "";
        }
        if (page.since() != null) { // Kéo toàn bộ thì máy chưa có gì để xoá
            String afterKey = page.table() == TABLES.size() ? page.afterId() : "";
            List<Tombstone> rows = changes.tombstones(page.userId(), page.since(), afterKey, remaining + 1);
            for (Tombstone row : rows.subList(0, Math.min(rows.size(), remaining))) {
                result.get(row.table()).deleted().add(row.id());
                afterKey = row.key();
            }
            if (rows.size() > remaining) {
                return new Collected(at(page, TABLES.size(), afterKey), result);
            }
        }
        return new Collected(at(page, -1, ""), result);
    }

    private static SyncCursor at(SyncCursor page, int table, String after) {
        return new SyncCursor(page.userId(), page.cefrLevel(), page.since(), page.until(), table, after,
                page.configVersion(), page.startedAt());
    }
}
