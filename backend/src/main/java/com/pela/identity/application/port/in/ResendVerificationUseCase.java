package com.pela.identity.application.port.in;

/** UC-01: gửi lại email xác minh đăng ký. Không cho biết email có tồn tại hay không. */
public interface ResendVerificationUseCase {

    void resendVerification(String email);
}
