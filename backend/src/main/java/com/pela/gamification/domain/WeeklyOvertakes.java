package com.pela.gamification.domain;

import java.util.Collection;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * So bảng tuần của lần tính trước với lần tính này để tìm ai vừa bị vượt (UC-12, SI-4). So bằng số sao nên kết quả giống
 * so hạng trong bảng Bạn bè, và kết bạn mới với người vốn đã ở trên thì không tính là bị vượt.
 */
public record WeeklyOvertakes(Map<UUID, Integer> before, Map<UUID, Integer> after) {

    /** Người có thêm sao: chỉ họ mới có thể vượt người khác. */
    public Set<UUID> climbers() {
        return after.entrySet().stream().filter(e -> e.getValue() > stars(before, e.getKey())).map(Map.Entry::getKey)
                .collect(Collectors.toSet());
    }

    /**
     * Những người trong {@code friends} vừa bị {@code climber} vượt: lần trước không đứng sau, lần này đứng sau. Người
     * chưa có sao nào trong tuần thì chưa có hạng để mất, người không còn trong bảng mới (bị đình chỉ, chờ xoá, ẩn khỏi bảng)
     * cũng không phải bị vượt: bỏ qua cả hai.
     */
    public Set<UUID> overtakenBy(UUID climber, Collection<UUID> friends) {
        return friends.stream()
                .filter(f -> after.containsKey(f) && stars(before, f) > 0 && stars(before, climber) <= stars(before, f)
                        && stars(after, climber) > stars(after, f))
                .collect(Collectors.toSet());
    }

    public int starsNow(UUID userId) {
        return stars(after, userId);
    }

    private static int stars(Map<UUID, Integer> board, UUID userId) {
        return board.getOrDefault(userId, 0);
    }
}
