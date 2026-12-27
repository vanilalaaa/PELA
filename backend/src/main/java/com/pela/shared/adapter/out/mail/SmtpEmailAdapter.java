package com.pela.shared.adapter.out.mail;

import com.pela.shared.application.port.out.EmailPort;
import com.pela.shared.application.port.out.SettingsPort;
import jakarta.annotation.PreDestroy;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.AddressException;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.Properties;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

/**
 * Gửi email qua SMTP (STARTTLS), dạng multipart/alternative từ mẫu của {@link EmailTemplates}. Không ghi log địa chỉ nhận
 * hay nội dung (PII, OTP).
 */
@Component
@EnableConfigurationProperties(MailProperties.class)
public class SmtpEmailAdapter implements EmailPort {

    private static final Logger log = LoggerFactory.getLogger(SmtpEmailAdapter.class);
    /** Email hỗ trợ dùng chung với màn Giới thiệu (GET /settings/about). */
    static final String ABOUT_SETTING = "settings.about";
    private static final int QUEUE = 500;
    private static final int SHUTDOWN_WAIT_SECONDS = 20;

    private final MailProperties properties;
    private final SettingsPort settings;
    private final JavaMailSenderImpl sender;
    private final ThreadPoolExecutor background;

    public SmtpEmailAdapter(MailProperties properties, SettingsPort settings) {
        this.properties = properties;
        this.settings = settings;
        this.sender = properties.configured() ? buildSender(properties) : null;
        this.background = new ThreadPoolExecutor(1, 1, 30, TimeUnit.SECONDS, new ArrayBlockingQueue<>(QUEUE),
                Thread.ofPlatform().name("email-", 0).factory());
        this.background.allowCoreThreadTimeOut(true);
        log.info("EmailPort={}", describe());
    }

    /** Dòng cho log khởi động: chỉ tên máy chủ, không có tài khoản hay mật khẩu. */
    String describe() {
        return sender == null ? "LOG" : "SMTP(host=" + properties.host() + ")";
    }

    private static JavaMailSenderImpl buildSender(MailProperties p) {
        JavaMailSenderImpl s = new JavaMailSenderImpl();
        s.setHost(p.host());
        s.setPort(p.port() == null ? 587 : p.port());
        s.setUsername(p.username());
        s.setPassword(p.password());
        s.setDefaultEncoding(StandardCharsets.UTF_8.name());
        Properties props = s.getJavaMailProperties();
        props.put("mail.transport.protocol", "smtp");
        String auth = String.valueOf(p.username() != null && !p.username().isBlank());
        props.put("mail.smtp.auth", auth);
        props.put("mail.smtp.starttls.enable", "true");
        props.put("mail.smtp.starttls.required", auth); // không bao giờ gửi mật khẩu qua kết nối chưa mã hoá
        // Không đặt hai giá trị này thì JavaMail tra tên máy qua DNS cho mỗi thư, có máy mất khoảng 5 giây
        props.put("mail.smtp.localhost", "localhost");
        props.put("mail.from", p.sender() == null ? "" : p.sender());
        props.put("mail.smtp.connectiontimeout", "10000");
        props.put("mail.smtp.timeout", "10000");
        props.put("mail.smtp.writetimeout", "10000");
        return s;
    }

    @Override
    public void send(String to, String template, Map<String, String> variables) {
        EmailTemplates.Rendered mail = EmailTemplates.render(template, withShared(variables));
        if (sender == null) {
            log.info("SMTP not configured; email suppressed: template={}", template);
            return;
        }
        try {
            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(properties.sender());
            helper.setTo(to);
            helper.setSubject(mail.subject());
            helper.setText(mail.text(), mail.html());
            sender.send(message);
        } catch (MessagingException | MailException ex) {
            throw new EmailException("Email delivery failed: template=" + template, ex);
        }
    }

    @Override
    public void sendLater(String to, String template, Map<String, String> variables) {
        try {
            background.execute(() -> {
                try {
                    send(to, template, variables);
                } catch (RuntimeException ex) {
                    Throwable cause = ex.getCause() == null ? ex : ex.getCause();
                    log.warn("Email failed: template={}, error={}", template, cause.getClass().getSimpleName());
                }
            });
        } catch (RejectedExecutionException ex) {
            log.warn("Email dropped, queue is full: template={}", template);
        }
    }

    /** Đăng nhập thử máy chủ SMTP; ném lỗi khi không kết nối hay đăng nhập được. */
    void testConnection() throws MessagingException {
        sender.testConnection();
    }

    boolean configured() {
        return sender != null;
    }

    private Map<String, String> withShared(Map<String, String> variables) {
        Map<String, String> all = new HashMap<>(variables);
        all.put("ASSET_URL", properties.assets());
        all.put("LOGO_URL", properties.logo());
        all.put("SUPPORT_EMAIL", supportEmail());
        return all;
    }

    /** Chưa điền email hỗ trợ ở system_setting thì dùng địa chỉ gửi. */
    private String supportEmail() {
        Object configured = settings.json(ABOUT_SETTING, Map.class).map(m -> m.get("supportEmail")).orElse(null);
        if (configured instanceof String s && !s.isBlank()) {
            return s.trim();
        }
        String from = properties.sender();
        try {
            return from == null || from.isBlank() ? "" : new InternetAddress(from).getAddress();
        } catch (AddressException ex) {
            return from;
        }
    }

    @PreDestroy
    void shutdown() throws InterruptedException {
        background.shutdown();
        background.awaitTermination(SHUTDOWN_WAIT_SECONDS, TimeUnit.SECONDS);
    }
}
