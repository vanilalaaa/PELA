package com.pela.onboarding.application.port.in;

import com.pela.shared.domain.CefrLevel;
import java.util.UUID;

/**
 * Trạng thái onboarding để app mở lại đúng màn (UC-02 POST-1, BR-19): đã có cấp → done; đã khảo sát nhưng chưa xếp
 * cấp → placementPending; chưa khảo sát → surveyPending.
 */
public interface OnboardingStatusUseCase {

    Status status(UUID userId);

    /** {@code orientedLevel} null khi chưa khảo sát; {@code cefrLevel} null khi chưa xếp cấp. */
    record Status(Step step, CefrLevel orientedLevel, CefrLevel cefrLevel) {
    }

    enum Step {
        SURVEY_PENDING("surveyPending"), PLACEMENT_PENDING("placementPending"), DONE("done");

        private final String code;

        Step(String code) {
            this.code = code;
        }

        public String code() {
            return code;
        }
    }
}
