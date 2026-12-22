package com.pela.shared.adapter.out;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

class SpringTransactionAdapterTest {

    private final SpringTransactionAdapter tx =
            new SpringTransactionAdapter(new TransactionTemplate(mock(PlatformTransactionManager.class)));
    private final List<String> ran = new ArrayList<>();

    @Test
    void failingAfterCommitWorkNeitherStopsOthersNorFailsTheCall() {
        String result = tx.inTransaction(() -> {
            tx.afterCommit(() -> {
                throw new IllegalStateException("push failed");
            });
            tx.afterCommit(() -> ran.add("second"));
            assertThat(ran).isEmpty();
            return "saved";
        });
        assertThat(result).isEqualTo("saved");
        assertThat(ran).containsExactly("second");
    }

    @Test
    void rollbackDropsWorkAndNextTransactionStartsClean() {
        assertThatThrownBy(() -> tx.inTransaction(() -> {
            tx.afterCommit(() -> ran.add("dropped"));
            throw new IllegalStateException("rollback");
        })).isInstanceOf(IllegalStateException.class);
        tx.inTransaction(() -> null);
        assertThat(ran).isEmpty();
    }

    @Test
    void withoutTransactionWorkRunsImmediately() {
        tx.afterCommit(() -> ran.add("now"));
        assertThat(ran).containsExactly("now");
    }
}
