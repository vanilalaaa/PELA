package com.pela.platform.application.usecase;

import com.pela.platform.application.port.in.AppFeedbackAdminUseCase;
import com.pela.platform.application.port.out.AppFeedbackPort;
import com.pela.platform.application.port.out.AppFeedbackPort.RatingSummary;
import com.pela.platform.application.port.out.AppFeedbackPort.ReportRow;
import com.pela.shared.application.port.out.AdminAuditPort;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.application.usecase.AdminInputs;
import com.pela.shared.domain.Paging;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class AppFeedbackAdminService implements AppFeedbackAdminUseCase {

    static final int NOTE_MAX = 500;

    private final AppFeedbackPort port;
    private final AdminAuditPort audit;
    private final TransactionPort tx;
    private final ClockPort clock;

    public AppFeedbackAdminService(AppFeedbackPort port, AdminAuditPort audit, TransactionPort tx, ClockPort clock) {
        this.port = port;
        this.audit = audit;
        this.tx = tx;
        this.clock = clock;
    }

    @Override
    public Page<ReportRow> reports(String status, int page, int limit) {
        boolean closed;
        if (status == null || status.equals("open")) {
            closed = false;
        } else if (status.equals("closed")) {
            closed = true;
        } else {
            throw AdminInputs.invalid("status", "status must be open or closed");
        }
        AdminInputs.requirePaging(page, limit);
        return new Page<>(port.pageReports(closed, Paging.offset(page, limit), limit), page, limit,
                port.countReports(closed));
    }

    @Override
    public ReportRow report(UUID reportId) {
        return port.findReportRow(reportId)
                .orElseThrow(() -> new NotFoundException("APP_REPORT_NOT_FOUND", "App report not found", null));
    }

    @Override
    public ReportRow resolve(UUID adminId, UUID reportId, String note) {
        return close(adminId, reportId, "resolved", note);
    }

    @Override
    public ReportRow dismiss(UUID adminId, UUID reportId, String note) {
        return close(adminId, reportId, "dismissed", note);
    }

    private ReportRow close(UUID adminId, UUID reportId, String status, String rawNote) {
        String note = rawNote == null || rawNote.isBlank() ? null : rawNote.trim();
        if (note != null && note.length() > NOTE_MAX) {
            throw AdminInputs.invalid("note", "note must be at most " + NOTE_MAX + " characters");
        }
        report(reportId);
        tx.inTransaction(() -> {
            if (!port.closeReport(reportId, status, note, adminId, clock.now())) {
                throw new ConflictException("REPORT_ALREADY_CLOSED", "Report is already closed", null);
            }
            Map<String, Object> after = new LinkedHashMap<>();
            after.put("status", status);
            after.put("note", note);
            audit.record(adminId, "app_report." + (status.equals("resolved") ? "resolve" : "dismiss"), "app_report",
                    reportId.toString(), Map.of("before", Map.of("status", "open"), "after", after));
            return null;
        });
        return report(reportId);
    }

    @Override
    public RatingsView ratings(int page, int limit) {
        AdminInputs.requirePaging(page, limit);
        return new RatingsView(port.ratingSummary(), port.pageRatings(Paging.offset(page, limit), limit), page,
                limit, port.countRatings());
    }

    @Override
    public RatingSummary ratingSummary() {
        return port.ratingSummary();
    }
}
