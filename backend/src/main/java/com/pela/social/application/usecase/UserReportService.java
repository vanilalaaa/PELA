package com.pela.social.application.usecase;

import com.pela.identity.application.port.in.UserDirectoryUseCase;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.social.application.port.in.UserReportUseCase;
import com.pela.social.application.port.out.UserReportPort;
import com.pela.social.application.port.out.UserReportPort.StoredReport;
import com.pela.social.domain.ReportPolicy;
import com.pela.social.domain.ReportReason;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class UserReportService implements UserReportUseCase {

    private final UserReportPort reports;
    private final UserDirectoryUseCase directory;
    private final ClockPort clock;

    public UserReportService(UserReportPort reports, UserDirectoryUseCase directory, ClockPort clock) {
        this.reports = reports;
        this.directory = directory;
        this.clock = clock;
    }

    @Override
    public List<ReasonView> reasons() {
        return Arrays.stream(ReportReason.values())
                .map(r -> new ReasonView(r.code(), r.requiresNote(), ReportPolicy.NOTE_MAX_LENGTH)).toList();
    }

    @Override
    public ReportReceipt report(UUID userId, UUID reportId, UUID targetId, String rawReason, String note) {
        if (reportId == null) {
            throw SocialErrors.invalid("reportId", "reportId is required");
        }
        if (targetId == null) {
            throw SocialErrors.invalid("userId", "userId is required");
        }
        var existing = reports.findById(reportId);
        if (existing.isPresent()) {
            return receipt(userId, existing.get());
        }
        if (userId.equals(targetId)) {
            throw SocialErrors.self("CANNOT_REPORT_SELF");
        }
        ReportReason reason = ReportReason.parse(rawReason)
                .orElseThrow(() -> SocialErrors.invalid("reason", "Unknown report reason"));
        ReportPolicy.Result checked = ReportPolicy.check(reason, note);
        if (checked.invalidField().isPresent()) {
            throw SocialErrors.invalid("note", "note is required for reason 'other' and at most "
                    + ReportPolicy.NOTE_MAX_LENGTH + " characters");
        }
        // K34: nhận với mọi learner đang tồn tại, bất kể trạng thái hay quan hệ chặn, để kết quả không lộ ai chặn mình
        if (!directory.learnerExists(targetId)) {
            throw SocialErrors.userNotFound();
        }
        if (reports.hasOpen(userId, targetId)) {
            throw SocialErrors.reportAlreadyOpen();
        }
        Instant now = clock.now();
        if (!reports.insert(reportId, userId, targetId, reason.code(), checked.note(), now)) {
            // Gửi lại đồng thời cùng reportId, hoặc vừa có báo cáo mở khác
            return reports.findById(reportId).map(r -> receipt(userId, r)).orElseThrow(SocialErrors::reportAlreadyOpen);
        }
        return new ReportReceipt(reportId, "open", now);
    }

    private static ReportReceipt receipt(UUID userId, StoredReport r) {
        if (!userId.equals(r.reporterId())) {
            throw new ConflictException("REPORT_ID_CONFLICT", "reportId is already used", null);
        }
        return new ReportReceipt(r.reportId(), r.status(), r.createdAt());
    }
}
