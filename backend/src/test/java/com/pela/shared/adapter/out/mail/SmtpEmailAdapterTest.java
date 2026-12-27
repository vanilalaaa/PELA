package com.pela.shared.adapter.out.mail;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pela.identity.domain.ReauthPurpose;
import com.pela.shared.adapter.out.mail.EmailTemplates.Rendered;
import com.pela.shared.application.port.out.EmailPort.EmailException;
import com.pela.shared.application.port.out.SettingsPort;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.boot.actuate.health.Status;

class SmtpEmailAdapterTest {

    private static final Map<String, String> SHARED = Map.of("ASSET_URL", "https://cdn.test/brand/email", "LOGO_URL",
            "https://cdn.test/logo.png", "SUPPORT_EMAIL", "help@example.test");
    private static final SettingsPort NO_SETTINGS = key -> Optional.empty();

    private static Rendered render(String template, Map<String, String> variables) {
        Map<String, String> all = new HashMap<>(SHARED);
        all.putAll(variables);
        return EmailTemplates.render(template, all);
    }

    @Test
    void everyTemplateRendersInBothFormatsWithItsSubject() {
        Map<String, String> otp = Map.of("email", "a@example.test", "otp", "123456", "expires_minutes", "5");
        Map<String, String> suspended = Map.of("email", "a@example.test", "reason", "Spam", "days", "7", "until", "01/01/2027");
        Map<String, Rendered> mails = Map.of(
                "Mã khôi phục mật khẩu PELA", render("password-reset-otp", otp),
                "Mã xác nhận thao tác trên tài khoản PELA", render("reauth-otp",
                        Map.of("otp", "123456", "expires_minutes", "5", "action", "delete_account")),
                "Tài khoản PELA của bạn đã bị tạm khoá", render("account-suspended-temporary", suspended),
                "Tài khoản PELA của bạn đã bị khoá vĩnh viễn", render("account-suspended-permanent", suspended));
        mails.forEach((subject, mail) -> {
            assertThat(mail.subject()).isEqualTo(subject);
            assertThat(mail.text()).contains("help@example.test").doesNotContain("{{", "<");
            assertThat(mail.html()).startsWith("<!DOCTYPE html>").doesNotContain("{{")
                    .contains("https://cdn.test/brand/email/", "https://cdn.test/logo.png", "mailto:help@example.test");
        });
    }

    @Test
    void permanentSuspensionDoesNotPromiseAutomaticReopening() {
        Rendered mail = render("account-suspended-permanent",
                Map.of("email", "a@example.test", "reason", "Spam"));
        assertThat(mail.text() + mail.html()).contains("Vĩnh viễn").doesNotContain("mở lại tự động", "tạm khoá");
    }

    @Test
    void adminTextIsEscapedInHtmlAndNeverExpandedAgain() {
        Rendered mail = render("account-suspended-temporary", Map.of("email", "a@example.test", "days", "7", "until", "01/01/2027",
                "reason", "<img src=x onerror=\"a\"> {{email}} $1"));
        assertThat(mail.html()).contains("&lt;img src=x onerror=&quot;a&quot;&gt; {{email}} $1").doesNotContain("<img src=x");
        assertThat(mail.text()).contains("<img src=x onerror=\"a\"> {{email}} $1");
    }

    @Test
    void everyReauthPurposeHasALabel() {
        for (ReauthPurpose purpose : ReauthPurpose.values()) {
            Rendered mail = render("reauth-otp", Map.of("otp", "1", "expires_minutes", "5", "action", purpose.code()));
            assertThat(mail.text()).doesNotContain(purpose.code());
        }
        assertThat(render("reauth-otp", Map.of("otp", "1", "expires_minutes", "5", "action", "change_email")).text())
                .contains("Đổi email");
    }

    @Test
    void missingVariableIsAnErrorInsteadOfALeftoverPlaceholder() {
        assertThatThrownBy(() -> render("reauth-otp", Map.of("otp", "1", "expires_minutes", "5")))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("action_label");
    }

    @Test
    void withoutSmtpHostEmailIsSuppressedAndHealthIsUnknown() {
        SmtpEmailAdapter adapter = new SmtpEmailAdapter(properties(""), NO_SETTINGS);
        assertThatCode(() -> adapter.send("a@example.test", "reauth-otp",
                Map.of("otp", "1", "expires_minutes", "5", "action", "change_email"))).doesNotThrowAnyException();
        assertThat(adapter.describe()).isEqualTo("LOG");
        assertThat(new MailHealthIndicator(adapter, Instant::now).health().getStatus()).isEqualTo(Status.UNKNOWN);
    }

    @Test
    void unreachableSmtpIsReportedWithoutCredentials() {
        SmtpEmailAdapter adapter = new SmtpEmailAdapter(properties("127.0.0.1"), NO_SETTINGS);
        assertThat(adapter.describe()).isEqualTo("SMTP(host=127.0.0.1)");
        assertThatThrownBy(() -> adapter.send("a@example.test", "reauth-otp",
                Map.of("otp", "1", "expires_minutes", "5", "action", "change_email"))).isInstanceOf(EmailException.class);
        var health = new MailHealthIndicator(adapter, Instant::now).health();
        assertThat(health.getStatus()).isEqualTo(Status.DOWN);
        assertThat(health.getDetails().toString()).doesNotContain("smtp-user", "smtp-secret");
    }

    /** Cổng 1 không có dịch vụ nào nghe: kết nối bị từ chối ngay. */
    private static MailProperties properties(String host) {
        return new MailProperties(host, 1, "smtp-user", "smtp-secret", "PELA <pela@example.test>",
                "https://cdn.test/brand/email/", "");
    }
}
