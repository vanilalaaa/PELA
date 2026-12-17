package com.pela.gamification.application.usecase;

import com.pela.gamification.application.port.in.StreakStatusUseCase;
import com.pela.gamification.application.port.out.StreakStatusPort;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class StreakStatusService implements StreakStatusUseCase {

    private final StreakStatusPort port;

    public StreakStatusService(StreakStatusPort port) {
        this.port = port;
    }

    @Override
    public Map<UUID, StreakStatus> statuses(Map<UUID, LocalDate> localToday) {
        Map<UUID, StreakStatusPort.Row> streaks = port.streaks(localToday.keySet());
        Set<UUID> active = port.activeOn(localToday);
        Map<UUID, StreakStatus> out = new HashMap<>();
        localToday.keySet().forEach(id -> {
            StreakStatusPort.Row r = streaks.get(id);
            out.put(id, new StreakStatus(active.contains(id), r == null ? 0 : r.currentStreak(),
                    r == null ? null : r.lastActiveDate()));
        });
        return out;
    }
}
