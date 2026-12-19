package com.pela.gamification.domain;

import com.pela.shared.domain.exception.ConflictException;
import java.time.LocalDate;
import java.util.Map;

/**
 * BR-11 tăng/ngắt streak theo ngày local của learner; BR-27 khôi phục: chỉ khi lỡ đúng 1 ngày, trước 23:59 ngày hôm
 * sau, tối đa N lần/tháng (đặt lại ngày 1, giờ local). Ngày khôi phục được đánh dấu "restored" và chỉ nối chuỗi, không
 * cộng thêm; learner vẫn phải học hôm nay thì streak mới tăng.
 */
public final class StreakPolicy {

    public static final String RESTORE_NOT_AVAILABLE = "STREAK_RESTORE_NOT_AVAILABLE";
    public static final String RESTORE_LIMIT_REACHED = "STREAK_RESTORE_LIMIT_REACHED";

    private StreakPolicy() {
    }

    /** Streak đang hiển thị hôm nay: chuỗi đứt (lỡ ≥ 1 ngày chưa khôi phục) thì 0. */
    public static int currentAt(StreakState s, LocalDate today) {
        if (s.lastActiveDate() == null || s.lastActiveDate().isBefore(today.minusDays(1))) {
            return 0;
        }
        return s.current();
    }

    /** Số lượt khôi phục đã dùng trong tháng của {@code today}. */
    public static int restoresUsedIn(StreakState s, LocalDate today) {
        return today.withDayOfMonth(1).equals(s.restoresMonth()) ? s.restoresUsed() : 0;
    }

    /** Ngày bị lỡ có thể khôi phục hôm nay (null nếu không có): đúng ngày hôm qua, chuỗi trước đó > 0. */
    public static LocalDate restorableDay(StreakState s, LocalDate today) {
        LocalDate yesterday = today.minusDays(1);
        if (s.lastActiveDate() == null) {
            return null;
        }
        // Chưa học hôm nay: chuỗi dừng ở hôm kia
        if (s.lastActiveDate().equals(today.minusDays(2)) && s.current() > 0) {
            return yesterday;
        }
        // Đã học hôm nay sau khi lỡ hôm qua: chuỗi cũ được giữ ở brokenStreak
        if (s.lastActiveDate().equals(today) && yesterday.equals(s.brokenOn()) && s.brokenStreak() != null
                && s.brokenStreak() > 0) {
            return yesterday;
        }
        return null;
    }

    /** BR-11: hoàn thành ít nhất một phiên trong ngày {@code day} (giờ local). */
    public static StreakState recordActivity(StreakState s, LocalDate day) {
        LocalDate last = s.lastActiveDate();
        if (last != null && !day.isAfter(last)) {
            return s; // cùng ngày hoặc dữ liệu cũ (job tạo bù): không đổi chuỗi
        }
        int current;
        Integer brokenStreak = null;
        LocalDate brokenOn = null;
        if (last != null && last.equals(day.minusDays(1))) {
            current = s.current() + 1;
        } else {
            current = 1;
            if (last != null && last.equals(day.minusDays(2)) && s.current() > 0) {
                brokenStreak = s.current();
                brokenOn = day.minusDays(1);
            }
        }
        return new StreakState(current, Math.max(s.longest(), current), day, s.restoresUsed(), s.restoresMonth(),
                brokenStreak, brokenOn);
    }

    /**
     * BR-11 cho phiên thuộc một ngày trước {@code lastActiveDate} (làm offline, đồng bộ sau): đếm lại chuỗi ngày liền nhau
     * kết thúc ở {@code lastActiveDate}. Ngày "restored" nối chuỗi nhưng không được đếm. Không bao giờ làm giảm streak.
     *
     * @param days ngày đã học (gồm ngày vừa ghi) → "active" hoặc "restored"
     */
    public static StreakState recordLateActivity(StreakState s, Map<LocalDate, String> days) {
        int run = 0;
        LocalDate day = s.lastActiveDate();
        while (days.containsKey(day)) {
            if (!"restored".equals(days.get(day))) {
                run++;
            }
            day = day.minusDays(1);
        }
        int current = Math.max(s.current(), run);
        boolean gapFilled = s.brokenOn() != null && days.containsKey(s.brokenOn());
        return new StreakState(current, Math.max(s.longest(), current), s.lastActiveDate(), s.restoresUsed(),
                s.restoresMonth(), gapFilled ? null : s.brokenStreak(), gapFilled ? null : s.brokenOn());
    }

    /** BR-27. Ném 409 STREAK_RESTORE_NOT_AVAILABLE / STREAK_RESTORE_LIMIT_REACHED. */
    public static StreakState restore(StreakState s, LocalDate today, int restoresPerMonth) {
        LocalDate missed = restorableDay(s, today);
        if (missed == null) {
            throw new ConflictException(RESTORE_NOT_AVAILABLE,
                    "Streak can be restored only when exactly one day was missed, before the end of the next day", null);
        }
        int used = restoresUsedIn(s, today);
        if (used >= restoresPerMonth) {
            throw new ConflictException(RESTORE_LIMIT_REACHED, "No streak restores left this month",
                    java.util.Map.of("restoresPerMonth", restoresPerMonth));
        }
        LocalDate month = today.withDayOfMonth(1);
        if (s.lastActiveDate().equals(today)) {
            int current = s.brokenStreak() + s.current();
            return new StreakState(current, Math.max(s.longest(), current), today, used + 1, month, null, null);
        }
        return new StreakState(s.current(), s.longest(), missed, used + 1, month, null, null);
    }
}
