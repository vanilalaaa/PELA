package com.pela.social.application.usecase;

import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.ForbiddenException;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.util.Map;

final class SocialErrors {

    private SocialErrors() {
    }

    /** Không tồn tại, không khả dụng hoặc có quan hệ chặn: trả cùng một lỗi để không lộ việc bị chặn. */
    static NotFoundException userNotFound() {
        return new NotFoundException("USER_NOT_FOUND", "User not found", null);
    }

    static NotFoundException requestNotFound() {
        return new NotFoundException("REQUEST_NOT_FOUND", "Friend request not found", null);
    }

    static ForbiddenException actionNotAllowed(boolean isRequester) {
        return new ForbiddenException("REQUEST_ACTION_NOT_ALLOWED", isRequester
                ? "The sender can only cancel a request" : "The recipient can only accept or reject a request", null);
    }

    static ConflictException requestPending() {
        return new ConflictException("REQUEST_PENDING", "A friend request is already pending", null);
    }

    static ConflictException alreadyFriends() {
        return new ConflictException("ALREADY_FRIENDS", "Already friends", null);
    }

    static ConflictException requestNotPending() {
        return new ConflictException("REQUEST_NOT_PENDING", "Friend request is no longer pending", null);
    }

    static ConflictException reportAlreadyOpen() {
        return new ConflictException("REPORT_ALREADY_OPEN", "An open report about this user already exists", null);
    }

    static ValidationFailedException self(String code) {
        return new ValidationFailedException(code, "Cannot target yourself", null);
    }

    static ValidationFailedException invalid(String field, String message) {
        return new ValidationFailedException("VALIDATION_FAILED", message,
                java.util.List.of(Map.of("field", field, "message", message)));
    }
}
