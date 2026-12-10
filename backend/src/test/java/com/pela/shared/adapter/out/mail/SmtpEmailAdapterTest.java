package com.pela.shared.adapter.out.mail;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import java.util.Map;
import org.junit.jupiter.api.Test;

class SmtpEmailAdapterTest {

    @Test
    void rendersSubjectAndBodyFromTemplate() {
        String[] mail = SmtpEmailAdapter.render("reauth-otp-delete_account", Map.of("code", "123456", "minutes", "5"));
        assertThat(mail[0]).isEqualTo("[PELA] Mã xác nhận của bạn");
        assertThat(mail[1]).contains("123456").contains("5 phút").contains("xoá tài khoản").doesNotContain("{{");
    }

    @Test
    void withoutSmtpHostEmailIsSuppressed() {
        SmtpEmailAdapter adapter = new SmtpEmailAdapter(new MailProperties("", 587, "", "", ""));
        assertThatCode(() -> adapter.send("a@example.test", "reauth-otp-change_email", Map.of("code", "1", "minutes", "5")))
                .doesNotThrowAnyException();
    }
}
