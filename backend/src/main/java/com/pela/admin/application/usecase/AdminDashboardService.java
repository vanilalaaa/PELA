package com.pela.admin.application.usecase;

import com.pela.admin.application.port.in.AdminActivityLogUseCase;
import com.pela.admin.application.port.in.AdminDashboardUseCase;
import com.pela.gamification.application.port.in.LearnerStatsUseCase;
import com.pela.identity.application.port.in.UserAdministrationUseCase;
import com.pela.platform.application.port.in.AppFeedbackAdminUseCase;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.usecase.AdminInputs;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

@Service
public class AdminDashboardService implements AdminDashboardUseCase {

    static final String ZONE = "admin.dashboard_timezone";
    static final int RECENT = 10;

    private final UserAdministrationUseCase users;
    private final LearnerStatsUseCase stats;
    private final AppFeedbackAdminUseCase feedback;
    private final AdminActivityLogUseCase activity;
    private final SettingsPort settings;
    private final ClockPort clock;

    public AdminDashboardService(UserAdministrationUseCase users, LearnerStatsUseCase stats,
            AppFeedbackAdminUseCase feedback, AdminActivityLogUseCase activity, SettingsPort settings,
            ClockPort clock) {
        this.users = users;
        this.stats = stats;
        this.feedback = feedback;
        this.activity = activity;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public Dashboard dashboard(String range) {
        String r = range == null ? "week" : range;
        ZoneId zone = ZoneId.of(settings.requiredString(ZONE));
        LocalDate today = LocalDate.ofInstant(clock.now(), zone);
        LocalDate from = switch (r) {
            case "week" -> today.minusDays(6);
            case "month" -> today.minusDays(29);
            case "year" -> today.withDayOfMonth(1).minusMonths(11);
            default -> throw AdminInputs.invalid("range", "range must be week, month or year");
        };
        var counts = users.learnerCounts(from.atStartOfDay(zone).toInstant(),
                today.plusDays(1).atStartOfDay(zone).toInstant(), zone);
        var rating = feedback.ratingSummary();
        return new Dashboard(r, from, today, counts.totalLearners(), stats.totalLessonsCompleted(), rating.average(),
                rating.count(), counts.newLearners(), series(r, from, today, counts.newPerDay()),
                counts.byLevel(), activity.list(null, null, null, null, 1, RECENT).items(), users.pendingAuthSync());
    }

    /** Đủ mọi kỳ (kỳ không có ai = 0): theo ngày với week/month, theo tháng với year. */
    static List<Point> series(String range, LocalDate from, LocalDate to, Map<LocalDate, Long> perDay) {
        Map<LocalDate, Long> buckets = new LinkedHashMap<>();
        boolean monthly = range.equals("year");
        for (LocalDate d = from; !d.isAfter(to); d = monthly ? d.plusMonths(1) : d.plusDays(1)) {
            buckets.put(d, 0L);
        }
        perDay.forEach((day, n) -> buckets.merge(monthly ? day.withDayOfMonth(1) : day, n, Long::sum));
        List<Point> out = new ArrayList<>();
        buckets.forEach((d, n) -> out.add(new Point(d, n)));
        return out;
    }
}
