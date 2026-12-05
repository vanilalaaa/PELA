package com.pela.platform.application.port.in;

import com.pela.platform.application.port.out.AppFeedbackPort.RatingRow;
import com.pela.platform.application.port.out.AppFeedbackPort.RatingSummary;
import com.pela.platform.application.port.out.AppFeedbackPort.ReportRow;
import java.util.List;
import java.util.UUID;

/** UC-29 tab App (báo cáo sự cố), UC-20 A1 (đánh giá ứng dụng). */
public interface AppFeedbackAdminUseCase {

    /** status: open | closed. */
    Page<ReportRow> reports(String status, int page, int limit);

    ReportRow report(UUID reportId);

    ReportRow resolve(UUID adminId, UUID reportId, String note);

    ReportRow dismiss(UUID adminId, UUID reportId, String note);

    RatingsView ratings(int page, int limit);

    RatingSummary ratingSummary();

    record Page<T>(List<T> items, int page, int limit, long total) {
    }

    record RatingsView(RatingSummary summary, List<RatingRow> items, int page, int limit, long total) {
    }
}
