package com.pela.notification.adapter.out.push;

import com.pela.notification.application.port.out.PushPort;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Dùng khi chưa cấu hình Firebase ({@link PushConfig}): chỉ ghi loại và số thiết bị, không ghi token, id hay nội dung. */
public class LoggingPushAdapter implements PushPort {

    private static final Logger log = LoggerFactory.getLogger(LoggingPushAdapter.class);

    @Override
    public void send(PushMessage message) {
        log.info("Push (log only) type={} devices={}", message.type(), message.tokens().size());
    }
}
