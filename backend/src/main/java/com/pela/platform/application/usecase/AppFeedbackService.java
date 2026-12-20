package com.pela.platform.application.usecase;

import com.pela.platform.application.port.in.AppFeedbackUseCase;
import com.pela.platform.application.port.out.AppFeedbackPort;
import com.pela.platform.application.port.out.AppFeedbackPort.NewReport;
import com.pela.platform.domain.AppFeedbackPolicy;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class AppFeedbackService implements AppFeedbackUseCase {

    private final AppFeedbackPort port;
    private final ClockPort clock;
    private final IdGeneratorPort ids;

    public AppFeedbackService(AppFeedbackPort port, ClockPort clock, IdGeneratorPort ids) {
        this.port = port;
        this.clock = clock;
        this.ids = ids;
    }

    @Override
    public UUID rate(UUID userId, Integer stars, String comment, String appVersion) {
        String trimmed = comment == null || comment.isBlank() ? null : comment.trim();
        AppFeedbackPolicy.checkRating(stars, trimmed, appVersion).ifPresent(f -> {
            throw invalid(f);
        });
        UUID id = ids.newId();
        port.insertRating(id, userId, stars, trimmed, appVersion, clock.now());
        return id;
    }

    @Override
    public AppReportReceipt report(UUID userId, ReportCommand c) {
        if (c.reportId() == null) {
            throw invalid("reportId");
        }
        var existing = port.findReport(c.reportId());
        if (existing.isPresent()) {
            return receipt(userId, existing.get());
        }
        String message = c.message() == null ? null : c.message().trim();
        AppFeedbackPolicy.checkReport(c.category(), message, c.source(), c.context()).ifPresent(f -> {
            throw invalid(f);
        });
        Instant now = clock.now();
        boolean inserted = port.insertReport(new NewReport(c.reportId(), userId, c.category(), message, c.source(),
                c.context() == null ? Map.of() : c.context(), c.questionId(), c.clipId(), now));
        if (!inserted) {
            return port.findReport(c.reportId()).map(r -> receipt(userId, r)).orElseThrow(() -> invalid("reportId"));
        }
        return new AppReportReceipt(c.reportId(), "open", now);
    }

    @Override
    public boolean reported(UUID userId, UUID reportId) {
        return port.findReport(reportId).filter(r -> userId.equals(r.userId())).isPresent();
    }

    private static AppReportReceipt receipt(UUID userId, AppFeedbackPort.StoredReport r) {
        if (!userId.equals(r.userId())) {
            throw new ConflictException("REPORT_ID_CONFLICT", "reportId is already used", null);
        }
        return new AppReportReceipt(r.reportId(), r.status(), r.createdAt());
    }

    private static ValidationFailedException invalid(String field) {
        return new ValidationFailedException("VALIDATION_FAILED", field + " is invalid",
                List.of(Map.of("field", field, "message", field + " is invalid")));
    }
}
