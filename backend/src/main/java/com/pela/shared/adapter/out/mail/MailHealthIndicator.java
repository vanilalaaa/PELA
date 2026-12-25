package com.pela.shared.adapter.out.mail;

import com.pela.shared.adapter.out.health.CachedHealthIndicator;
import com.pela.shared.application.port.out.ClockPort;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.actuate.health.Health;
import org.springframework.stereotype.Component;

/** Thành phần {@code mail}: UP = đăng nhập SMTP được, DOWN = không được, UNKNOWN = chưa cấu hình (chỉ ghi log). */
@Component("mailHealthIndicator")
class MailHealthIndicator extends CachedHealthIndicator {

    private final SmtpEmailAdapter email;

    /** ObjectProvider: khi EmailPort dùng adapter khác (vd bản giả trong test) thì không có gì để kiểm. */
    @Autowired
    MailHealthIndicator(ObjectProvider<SmtpEmailAdapter> email, ClockPort clock) {
        this(email.getIfAvailable(), clock);
    }

    MailHealthIndicator(SmtpEmailAdapter email, ClockPort clock) {
        super(clock);
        this.email = email;
    }

    @Override
    protected Health check() {
        if (email == null || !email.configured()) {
            return Health.unknown().withDetail("mode", "LOG").build();
        }
        try {
            email.testConnection();
            return Health.up().build();
        } catch (Exception ex) {
            return Health.down().withDetail("error", ex.getClass().getSimpleName()).build();
        }
    }
}
