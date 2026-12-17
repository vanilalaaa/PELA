package com.pela.notification.application.port.out;

import java.time.LocalDate;
import java.util.UUID;

/** Ngày local gần nhất đã gửi từng loại nhắc (bảng reminder_sent). */
public interface ReminderLogPort {

    /** Giữ lượt gửi cho ngày này. @return false nếu đã gửi cho ngày này hoặc ngày sau đó */
    boolean claim(UUID userId, String type, LocalDate localDate);
}
