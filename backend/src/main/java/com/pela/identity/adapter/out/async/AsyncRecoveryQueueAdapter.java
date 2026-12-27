package com.pela.identity.adapter.out.async;

import com.pela.identity.application.port.out.RecoveryQueuePort;
import jakarta.annotation.PreDestroy;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/** Luồng riêng cho mã khôi phục: không phải chờ sau hàng thư báo khoá tài khoản hàng loạt. */
@Component
public class AsyncRecoveryQueueAdapter implements RecoveryQueuePort {

    private static final Logger log = LoggerFactory.getLogger(AsyncRecoveryQueueAdapter.class);
    private static final int THREADS = 4;
    private static final int QUEUE = 200;
    private static final int SHUTDOWN_WAIT_SECONDS = 20;

    private final ThreadPoolExecutor executor;

    public AsyncRecoveryQueueAdapter() {
        executor = new ThreadPoolExecutor(THREADS, THREADS, 30, TimeUnit.SECONDS, new ArrayBlockingQueue<>(QUEUE),
                Thread.ofPlatform().name("recovery-", 0).factory());
        executor.allowCoreThreadTimeOut(true);
    }

    @Override
    public boolean submit(Runnable task) {
        try {
            executor.execute(() -> {
                try {
                    task.run();
                } catch (RuntimeException ex) {
                    log.warn("Recovery code task failed: {}", ex.getClass().getSimpleName());
                }
            });
            return true;
        } catch (RejectedExecutionException ex) {
            log.warn("Recovery code request rejected: queue is full");
            return false;
        }
    }

    @PreDestroy
    void shutdown() throws InterruptedException {
        executor.shutdown();
        if (!executor.awaitTermination(SHUTDOWN_WAIT_SECONDS, TimeUnit.SECONDS)) {
            executor.shutdownNow();
        }
    }
}
