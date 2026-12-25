package com.pela.shared.application.port.out;

import java.util.Map;

/**
 * Gửi email giao dịch (OTP, thông báo khoá tài khoản). Nội dung lấy từ mẫu {@code templates/email/{template}.txt} (dòng
 * đầu là tiêu đề) và {@code .html}, không viết trong code.
 * Chưa cấu hình SMTP thì adapter chỉ ghi log tên mẫu (không ghi địa chỉ hay nội dung).
 */
public interface EmailPort {

    /** Gửi ngay; lỗi ném {@link EmailException}. */
    void send(String to, String template, Map<String, String> variables);

    /** Xếp hàng gửi ở nền: người gọi không chờ SMTP và không biết kết quả (lỗi chỉ ghi log). */
    void sendLater(String to, String template, Map<String, String> variables);

    class EmailException extends RuntimeException {

        public EmailException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
