package com.pela.shared.adapter.out.mail;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * SMTP đọc từ biến môi trường SMTP_* / MAIL_FROM. {@code host} trống = không gửi, chỉ ghi log. {@code assetUrl} là thư
 * mục ảnh công khai của email; {@code logoUrl} trống = {@code mascot-badge.png} trong thư mục đó.
 */
@ConfigurationProperties(prefix = "pela.mail")
public record MailProperties(String host, Integer port, String username, String password, String from, String assetUrl,
        String logoUrl) {

    public boolean configured() {
        return host != null && !host.isBlank();
    }

    String sender() {
        return from == null || from.isBlank() ? username : from;
    }

    String assets() {
        return assetUrl == null ? "" : assetUrl.trim().replaceAll("/+$", "");
    }

    String logo() {
        return logoUrl == null || logoUrl.isBlank() ? assets() + "/mascot-badge.png" : logoUrl.trim();
    }

    @Override
    public String toString() {
        return "MailProperties[host=" + host + ", port=" + port + "]";
    }
}
