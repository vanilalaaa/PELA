package com.pela.shared.adapter.out;

import com.pela.shared.application.port.out.TransactionPort;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/** Transaction Spring; JdbcTemplate của mọi adapter bên trong tham gia cùng transaction. */
@Component
public class SpringTransactionAdapter implements TransactionPort {

    private static final Logger log = LoggerFactory.getLogger(SpringTransactionAdapter.class);

    private final TransactionTemplate tx;
    private final ThreadLocal<List<Runnable>> afterCommit = new ThreadLocal<>();

    public SpringTransactionAdapter(TransactionTemplate tx) {
        this.tx = tx;
    }

    @Override
    public <T> T inTransaction(Supplier<T> work) {
        if (afterCommit.get() != null) {
            return tx.execute(status -> work.get());
        }
        List<Runnable> pending = new ArrayList<>();
        T result;
        afterCommit.set(pending);
        try {
            result = tx.execute(status -> work.get());
        } finally {
            afterCommit.remove();
        }
        pending.forEach(SpringTransactionAdapter::runSafely);
        return result;
    }

    @Override
    public void afterCommit(Runnable work) {
        List<Runnable> pending = afterCommit.get();
        if (pending == null) {
            runSafely(work);
        } else {
            pending.add(work);
        }
    }

    /** Dữ liệu đã commit: một việc phụ lỗi không chặn việc sau và không làm hỏng phản hồi. */
    private static void runSafely(Runnable work) {
        try {
            work.run();
        } catch (RuntimeException ex) {
            log.warn("after-commit work failed: {}", ex.getClass().getSimpleName());
        }
    }
}
