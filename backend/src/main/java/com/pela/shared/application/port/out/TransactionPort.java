package com.pela.shared.application.port.out;

import java.util.function.Supplier;

/**
 * Chạy nhiều thao tác ghi (có thể của nhiều module, mỗi module qua port riêng) trong một transaction DB. Ném exception
 * thì rollback toàn bộ.
 */
public interface TransactionPort {

    <T> T inTransaction(Supplier<T> work);

    /**
     * Việc phụ (thông báo, push…) chạy sau khi transaction ngoài cùng đã commit và trả kết nối; rollback thì bỏ. Không có
     * transaction thì chạy ngay. Việc ném lỗi chỉ bị ghi log, các việc sau vẫn chạy.
     */
    default void afterCommit(Runnable work) {
        work.run();
    }
}
