package com.pela.challenge.domain;

import com.pela.shared.domain.generator.Mulberry32;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/** Luật lịch, cỡ bài và Star của Challenge (BR-5, BR-16, BR-17, Weekly.Generate.Trigger, Challenge.Generate.Size). */
public final class ChallengePolicy {

    private ChallengePolicy() {
    }

    /** Chủ nhật theo giờ local: Weekly thay Daily (UC-09, UC-22). */
    public static ChallengeType typeOn(LocalDate date) {
        return date.getDayOfWeek() == DayOfWeek.SUNDAY ? ChallengeType.WEEKLY : ChallengeType.DAILY;
    }

    public static LocalDate nextWeeklyDate(LocalDate today) {
        return today.with(TemporalAdjusters.nextOrSame(DayOfWeek.SUNDAY));
    }

    /** Seed của bộ chọn từ và bộ sinh câu; app offline dùng cùng công thức. */
    public static int seed(UUID userId, LocalDate date, ChallengeType type) {
        return Mulberry32.fnv1a32(userId + ":" + date + ":" + type.db());
    }

    /**
     * Cỡ bài theo daily_goal_minutes (setting {@code challenge.*.size_by_minutes}); chưa có hồ sơ thì dùng mức nhỏ nhất.
     */
    public static int size(Map<String, Integer> sizeByMinutes, Integer minutes) {
        if (minutes != null && sizeByMinutes.containsKey(minutes.toString())) {
            return sizeByMinutes.get(minutes.toString());
        }
        return sizeByMinutes.entrySet().stream()
                .min((a, b) -> Integer.compare(Integer.parseInt(a.getKey()), Integer.parseInt(b.getKey())))
                .map(Map.Entry::getValue).orElse(0);
    }

    /**
     * Bộ từ của phiên do app sinh có thể là kết quả của {@code ChallengeComposer} không (BR-23): chặn phiên quá ngắn để lấy
     * trọn sao. Dùng khoảng cỡ bài của setting, không dùng đúng cỡ hiện tại, vì learner có thể đổi mục tiêu phút học sau
     * khi làm bài. Bài chỉ được ngắn hơn khi thật sự thiếu từ.
     *
     * @param vocabIds       từ của từng câu
     * @param availableDaily số từ server có để phát Daily (kho của cấp và thẻ trong pool)
     */
    public static boolean isPossibleSelection(ChallengeType type, List<UUID> vocabIds, Map<String, Integer> sizeByMinutes,
            int weeklyMinWords, int availableDaily) {
        int size = vocabIds.size();
        int min = sizeByMinutes.values().stream().mapToInt(Integer::intValue).min().orElse(0);
        int max = sizeByMinutes.values().stream().mapToInt(Integer::intValue).max().orElse(0);
        Map<UUID, Long> uses = vocabIds.stream().collect(Collectors.groupingBy(v -> v, Collectors.counting()));
        if (size == 0 || size > max) {
            return false;
        }
        if (type == ChallengeType.DAILY) {
            return uses.size() == size && size >= Math.min(min, availableDaily);
        }
        // Weekly thiếu từ thì lặp lại, mỗi từ tối đa 2 lần (K9); ngắn hơn mức nhỏ nhất chỉ khi mọi từ đã lặp đủ 2 lần
        return uses.size() >= weeklyMinWords && uses.values().stream().allMatch(n -> n <= 2)
                && size >= Math.min(min, 2 * uses.size());
    }

    /** BR-16 (Daily) / BR-17 (Weekly + 1 sao khi đúng 100%, tối đa 6). Không làm tròn. */
    public static int stars(ChallengeType type, int correct, int total, List<double[]> bands, boolean weeklyBonus) {
        if (total <= 0) {
            return 0;
        }
        double pct = 100.0 * Math.min(Math.max(correct, 0), total) / total;
        int best = 0;
        double bestMin = Double.NEGATIVE_INFINITY;
        for (double[] b : bands) {
            if (pct >= b[0] && b[0] > bestMin) {
                best = (int) b[1];
                bestMin = b[0];
            }
        }
        best = Math.min(5, best);
        if (type == ChallengeType.WEEKLY && weeklyBonus && correct >= total) {
            best += 1;
        }
        return Math.min(type.maxStars(), best);
    }
}
