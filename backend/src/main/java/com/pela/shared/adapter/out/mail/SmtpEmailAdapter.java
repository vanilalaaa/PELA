package com.pela.shared.adapter.out.mail;

import com.pela.shared.application.port.out.EmailPort;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Properties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.core.io.ClassPathResource;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

/**
 * Gửi email qua SMTP (STARTTLS). Mẫu nằm ở {@code templates/email/{template}.txt}: dòng đầu là tiêu đề, phần còn lại
 * là nội dung; {@code {{tên}}} được thay bằng biến. Không ghi log địa chỉ nhận hay nội dung (PII, OTP).
 */
@Component
@EnableConfigurationProperties(MailProperties.class)
public class SmtpEmailAdapter implements EmailPort {

    private static final Logger log = LoggerFactory.getLogger(SmtpEmailAdapter.class);

    private final MailProperties properties;
    private final JavaMailSenderImpl sender;

    public SmtpEmailAdapter(MailProperties properties) {
        this.properties = properties;
        this.sender = properties.configured() ? buildSender(properties) : null;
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
        props.put("mail.smtp.auth", String.valueOf(p.username() != null && !p.username().isBlank()));
        props.put("mail.smtp.starttls.enable", "true");
        props.put("mail.smtp.connectiontimeout", "10000");
        props.put("mail.smtp.timeout", "10000");
        props.put("mail.smtp.writetimeout", "10000");
        return s;
    }

    @Override
    public void send(String to, String template, Map<String, String> variables) {
        String[] rendered = render(template, variables);
        if (sender == null) {
            log.info("SMTP not configured; email suppressed: template={}", template);
            return;
        }
        try {
            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, false, StandardCharsets.UTF_8.name());
            helper.setFrom(properties.from() == null || properties.from().isBlank() ? properties.username() : properties.from());
            helper.setTo(to);
            helper.setSubject(rendered[0]);
            helper.setText(rendered[1], false);
            sender.send(message);
        } catch (MessagingException | MailException ex) {
            throw new EmailException("Email delivery failed: template=" + template, ex);
        }
    }

    static String[] render(String template, Map<String, String> variables) {
        String raw;
        try (InputStream in = new ClassPathResource("templates/email/" + template + ".txt").getInputStream()) {
            raw = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException ex) {
            throw new IllegalStateException("Missing email template: " + template, ex);
        }
        for (Map.Entry<String, String> v : variables.entrySet()) {
            raw = raw.replace("{{" + v.getKey() + "}}", v.getValue());
        }
        raw = raw.replace("\r\n", "\n");
        int nl = raw.indexOf('\n');
        return new String[] {raw.substring(0, nl).trim(), raw.substring(nl + 1).trim()};
    }
}
