package com.pela.shared.application.port.out;

import java.time.Duration;

/** Chờ giữa các lần thử lại khi nhà cung cấp AI báo vượt hạn mức; test thay bằng bản không chờ. */
public interface SleepPort {

    void sleep(Duration duration);
}
