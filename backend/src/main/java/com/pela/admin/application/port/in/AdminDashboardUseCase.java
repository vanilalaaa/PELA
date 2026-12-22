package com.pela.admin.application.port.in;

import com.pela.admin.application.port.in.AdminActivityLogUseCase.LogEntry;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** UC-20: thẻ tổng quan, biểu đồ học viên mới và theo cấp, hoạt động gần đây. */
public interface AdminDashboardUseCase {

    /** range: week (7 ngày), month (30 ngày), year (12 tháng). */
    Dashboard dashboard(String range);

    record Point(LocalDate period, long count) {
    }

    record Dashboard(String range, LocalDate from, LocalDate to, long totalLearners, long lessonsCompleted,
            double averageRating, long ratingCount, long newLearners, List<Point> newLearnerSeries,
            Map<String, Long> learnersByLevel, List<LogEntry> recentActivity, long pendingAuthSync,
            Previous previous) {
    }

    /**
     * API-71. {@code newLearners}, {@code newLearnerSeries}: kỳ liền trước [from, to], cùng số điểm với kỳ này.
     * {@code totalLearners}, {@code lessonsCompleted}: tính tới hết ngày này của tháng trước, không theo range.
     */
    record Previous(LocalDate from, LocalDate to, long newLearners, List<Point> newLearnerSeries, long totalLearners,
            long lessonsCompleted) {
    }
}
