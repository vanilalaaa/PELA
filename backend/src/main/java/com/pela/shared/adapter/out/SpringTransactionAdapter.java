package com.pela.shared.adapter.out;

import com.pela.shared.application.port.out.TransactionPort;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Supplier;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/** Transaction Spring; JdbcTemplate của mọi adapter bên trong tham gia cùng transaction. */
@Component
public class SpringTransactionAdapter implements TransactionPort {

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
        pending.forEach(Runnable::run);
        return result;
    }

    @Override
    public void afterCommit(Runnable work) {
        List<Runnable> pending = afterCommit.get();
        if (pending == null) {
            work.run();
        } else {
            pending.add(work);
        }
    }
}
