package com.pela.notification.application.usecase;

import com.pela.shared.domain.exception.ValidationFailedException;
import java.util.List;
import java.util.Map;

final class NotificationErrors {

    private NotificationErrors() {
    }

    static ValidationFailedException invalid(String field, String message) {
        return new ValidationFailedException("VALIDATION_FAILED", message,
                List.of(Map.of("field", field, "message", message)));
    }
}
