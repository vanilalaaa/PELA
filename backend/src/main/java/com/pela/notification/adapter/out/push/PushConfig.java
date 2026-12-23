package com.pela.notification.adapter.out.push;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.notification.application.port.out.DevicePort;
import com.pela.notification.application.port.out.PushPort;
import com.pela.shared.application.port.out.ClockPort;
import java.nio.file.Path;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.web.client.RestClient;

/**
 * Chọn adapter push: có tệp service account (biến môi trường {@code FCM_SERVICE_ACCOUNT_PATH}) thì gửi qua FCM; không
 * có, hoặc tệp đọc không được, thì ghi log. Push là phần phụ nên cấu hình sai không chặn backend khởi động.
 */
@Configuration
class PushConfig {

    private static final Logger log = LoggerFactory.getLogger(PushConfig.class);
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(5);
    private static final Duration READ_TIMEOUT = Duration.ofSeconds(10);
    private static final int THREADS = 2;
    private static final int QUEUE = 1000;
    private static final int SHUTDOWN_WAIT_SECONDS = 10;

    /** Hàng đợi có giới hạn: FCM chậm thì bỏ bớt push thay vì giữ bộ nhớ. */
    @Bean(defaultCandidate = false)
    ThreadPoolTaskExecutor pushExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setThreadNamePrefix("push-");
        executor.setCorePoolSize(THREADS);
        executor.setMaxPoolSize(THREADS);
        executor.setQueueCapacity(QUEUE);
        executor.setAllowCoreThreadTimeOut(true);
        executor.setWaitForTasksToCompleteOnShutdown(true);
        executor.setAwaitTerminationSeconds(SHUTDOWN_WAIT_SECONDS);
        return executor;
    }

    @Bean
    PushPort pushPort(@Value("${pela.fcm.service-account-path:}") String path,
            @Value("${pela.fcm.base-url:https://fcm.googleapis.com}") String baseUrl,
            @Value("${pela.fcm.ttl:PT6H}") Duration ttl, RestClient.Builder builder, DevicePort devices,
            ObjectMapper json, ClockPort clock,
            @Qualifier("pushExecutor") ThreadPoolTaskExecutor executor) {
        if (path.isBlank()) {
            log.info("Push notifications are logged only: FCM_SERVICE_ACCOUNT_PATH is not set");
            return new LoggingPushAdapter();
        }
        FcmServiceAccount account;
        try {
            account = FcmServiceAccount.load(Path.of(path.trim()), json);
        } catch (RuntimeException e) {
            log.error("Push notifications are logged only: {}", e.getMessage());
            return new LoggingPushAdapter();
        }
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(CONNECT_TIMEOUT);
        requestFactory.setReadTimeout(READ_TIMEOUT);
        RestClient client = builder.clone().requestFactory(requestFactory).build();
        log.info("Push notifications use FCM");
        return new FcmPushAdapter(client, baseUrl, account.projectId(),
                new FcmAccessTokens(client, account, json, clock), devices, json, executor, ttl);
    }
}
