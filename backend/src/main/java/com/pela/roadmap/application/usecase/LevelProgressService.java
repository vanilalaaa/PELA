package com.pela.roadmap.application.usecase;

import com.pela.roadmap.application.port.in.LevelProgressUseCase;
import com.pela.roadmap.application.port.out.LevelProgressPort;
import com.pela.shared.domain.CefrLevel;
import java.util.EnumMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class LevelProgressService implements LevelProgressUseCase {

    static final String LOCKED = "locked";
    static final String UNLOCKED = "unlocked";
    static final String COMPLETED = "completed";

    private final LevelProgressPort progress;

    public LevelProgressService(LevelProgressPort progress) {
        this.progress = progress;
    }

    @Override
    public void placeAt(UUID userId, CefrLevel level) {
        Map<CefrLevel, String> current = progress.statuses(userId);
        Map<CefrLevel, String> next = new EnumMap<>(CefrLevel.class);
        for (CefrLevel l : CefrLevel.values()) {
            boolean completed = COMPLETED.equals(current.get(l));
            if (l.isBelow(level)) {
                next.put(l, COMPLETED);
            } else if (l == level) {
                next.put(l, completed ? COMPLETED : UNLOCKED);
            } else {
                next.put(l, completed ? COMPLETED : LOCKED);
            }
        }
        progress.save(userId, next);
    }

    @Override
    public void moveDownTo(UUID userId, CefrLevel level) {
        String status = progress.statuses(userId).get(level);
        if (status == null || LOCKED.equals(status)) {
            progress.save(userId, Map.of(level, UNLOCKED));
        }
    }

    @Override
    public void complete(UUID userId, CefrLevel level) {
        progress.save(userId, Map.of(level, COMPLETED));
    }

    @Override
    public Map<CefrLevel, String> statuses(UUID userId) {
        return progress.statuses(userId);
    }
}
