package com.pela.shared.adapter.out.mail;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** SMTP đọc từ biến môi trường SMTP_* / MAIL_FROM. {@code host} trống = không gửi, chỉ ghi log. */
@ConfigurationProperties(prefix = "pela.mail")
public record MailProperties(String host, Integer port, String username, String password, String from) {

    public boolean configured() {
        return host != null && !host.isBlank();
    }

    @Override
    public String toString() {
        return "MailProperties[host=" + host + ", port=" + port + "]";
    }
}
